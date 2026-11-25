/**
 * Server-authoritative checkout totals, shared by the cart/checkout quote endpoint and order creation,
 * so the customer always sees exactly what an order would store. All lines are re-priced from DB data.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { db, cartItemsTable, productsTable, couponsTable, couponRedemptionsTable } from "@workspace/db";
import { evaluateCoupons, toHalalas, toSar } from "./commerce-rules";
import { loadVariants, asVariantCommerce } from "./variant-data";
import { LineError, computeOrderTax, effectiveTaxInclusion, lineName, priceLine, type LineSnapshot } from "./variant-commerce";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Exec = typeof db | Tx;

export interface QuoteLine extends LineSnapshot {
  cartItemId: number;
  displayName: string;
  discount: number;
  vatAmount: number;
  /** Line amount the customer pays: net after discount, plus exclusive VAT. */
  lineTotal: number;
  taxSetupRequired: boolean;
}

export interface CheckoutQuote {
  lines: QuoteLine[];
  subtotal: number;
  discountTotal: number;
  taxableBase: number;
  vatTotal: number;
  exclusiveVat: number;
  includedVat: number;
  /** No shipping rule is configured; null means "not charged / not configured", never a guessed fee. */
  shipping: number | null;
  total: number;
  appliedCoupons: { couponId: number; code: string; kind: string; value: number; discount: number }[];
  couponError: string | null;
  /** True when any taxable line lacks an inclusive/exclusive decision: order submission is blocked. */
  taxSetupRequired: boolean;
  canSubmit: boolean;
}

export const normaliseCouponCodes = (raw: unknown): string[] | null => {
  const list = raw ?? [];
  if (!Array.isArray(list) || list.length > 3 || list.some(c => typeof c !== "string" || !/^[A-Za-z0-9-]{3,32}$/.test(c))) return null;
  return [...new Set((list as string[]).map(c => c.trim().toUpperCase()))];
};

/**
 * Prices a session cart. With `lock`, product rows are share-locked and coupons row-locked (order creation).
 * `strict` (order creation) throws on tax-setup or coupon problems; non-strict returns them as flags so
 * the cart/checkout can show a clear setup-required message instead of guessing.
 */
export async function quoteCart(exec: Exec, sessionId: string, couponCodes: string[], opts: { lock?: boolean; strict?: boolean } = {}): Promise<CheckoutQuote> {
  const cart = await exec.select().from(cartItemsTable).where(eq(cartItemsTable.sessionId, sessionId)).orderBy(cartItemsTable.id);
  if (cart.length === 0) {
    if (opts.strict) throw new Error("Cart is empty");
    return { lines: [], subtotal: 0, discountTotal: 0, taxableBase: 0, vatTotal: 0, exclusiveVat: 0, includedVat: 0, shipping: null, total: 0, appliedCoupons: [], couponError: null, taxSetupRequired: false, canSubmit: false };
  }
  const productIds = [...new Set(cart.map(c => c.productId))];
  const q = exec.select().from(productsTable).where(inArray(productsTable.id, productIds));
  const products = opts.lock ? await q.for("share") : await q;
  const byId = new Map(products.map(p => [p.id, p]));
  const variantsByProduct = await loadVariants(productIds, exec);
  const priced = cart.map(c => {
    const product = byId.get(c.productId);
    if (!product) throw new LineError("unavailable", `Product ${c.productId} is unavailable`);
    const variants = (variantsByProduct.get(c.productId) ?? []).map(asVariantCommerce);
    // Non-strict pricing defers only the tax-treatment decision; drafts, foreign/unsaleable packs still throw.
    const line = priceLine(product, variants, c.variantId, c.quantity, { deferTaxSetup: !opts.strict });
    const variant = c.variantId == null ? null : variants.find(v => v.id === c.variantId) ?? null;
    const vatKnown = (variant ?? product).vatRate != null;
    const taxSetupRequired = !vatKnown || (line.vatRate > 0 && effectiveTaxInclusion(product, variant) === "unspecified");
    return { cartItemId: c.id, line, taxSetupRequired };
  });

  // Coupons are validated server-side against the same priced lines that the order will store.
  let couponError: string | null = null;
  let applied: CheckoutQuote["appliedCoupons"] = [];
  let discountTotal = 0;
  if (couponCodes.length) {
    const cq = exec.select().from(couponsTable).where(inArray(couponsTable.code, couponCodes));
    const coupons = opts.lock ? await cq.for("update") : await cq;
    if (coupons.length !== couponCodes.length) couponError = "unknown";
    else {
      const usage = new Map<number, { total: number; byCompany: number }>();
      for (const c of coupons) {
        const [u] = await exec.select({ n: sql<number>`count(*)::int` }).from(couponRedemptionsTable).where(eq(couponRedemptionsTable.couponId, c.id));
        usage.set(c.id, { total: u.n, byCompany: 0 });
      }
      const categoryOf = new Map(products.map(p => [p.id, p.categoryId]));
      const result = evaluateCoupons(coupons.map(c => ({
        id: c.id, code: c.code, kind: c.kind, value: Number(c.value), productIds: c.productIds, categoryIds: c.categoryIds,
        minOrderSar: c.minOrderSar == null ? null : Number(c.minOrderSar), startsAt: c.startsAt, endsAt: c.endsAt,
        usageLimit: c.usageLimit, perCompanyLimit: c.perCompanyLimit, stackable: c.stackable, active: c.active && c.archivedAt == null,
      })), priced.map(p => ({ productId: p.line.productId, categoryId: categoryOf.get(p.line.productId) ?? null, subtotal: p.line.subtotal })),
      new Date(), usage, null);
      if (result.ok) { applied = result.applied; discountTotal = result.discountTotal; }
      else couponError = result.reason;
    }
    if (couponError && opts.strict) throw new Error(`Coupon unavailable: ${couponError}`);
  }

  const taxSetupRequired = priced.some(p => p.taxSetupRequired);
  // Lines whose treatment is undecided are taxed as 0 for DISPLAY ONLY and the quote is marked unsubmittable.
  const tax = computeOrderTax(priced.map(p => ({ ...p.line, vatRate: p.taxSetupRequired ? 0 : p.line.vatRate })), discountTotal);
  const subtotalH = priced.reduce((s, p) => s + toHalalas(p.line.subtotal), 0);
  const lines: QuoteLine[] = priced.map((p, i) => {
    const net = tax.lines[i].net;
    const vat = p.taxSetupRequired ? 0 : tax.lines[i].vatAmount;
    const exclusive = p.line.priceTaxInclusion === "exclusive";
    return {
      ...p.line, cartItemId: p.cartItemId, displayName: lineName(p.line.productName, p.line.packLabel),
      discount: toSar(toHalalas(p.line.subtotal) - toHalalas(net)), vatAmount: vat,
      lineTotal: toSar(toHalalas(net) + (exclusive ? toHalalas(vat) : 0)), taxSetupRequired: p.taxSetupRequired,
    };
  });
  return {
    lines, subtotal: toSar(subtotalH), discountTotal: toSar(toHalalas(discountTotal)),
    taxableBase: toSar(subtotalH - toHalalas(discountTotal) - toHalalas(tax.includedVat)),
    vatTotal: tax.vatTotal, exclusiveVat: tax.exclusiveVat, includedVat: tax.includedVat,
    shipping: null, total: tax.total, appliedCoupons: applied, couponError, taxSetupRequired,
    canSubmit: !taxSetupRequired && !couponError,
  };
}
