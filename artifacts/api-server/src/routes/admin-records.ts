/**
 * Admin-only invoice, inventory and warranty records. Mounted behind the central /admin requireAdmin + CSRF boundary.
 * Nothing here issues a tax invoice, invents stock, or invents warranty terms.
 */
import { Router, type Response } from "express";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { audit } from "../lib/admin-security";

const router = Router();
const slotOf = (res: Response) => (res.locals.adminSession?.slot as number | undefined) ?? null;
const bad = (res: Response) => res.status(400).json({ error: "بيانات غير صالحة / Invalid data" });

/**
 * Document type is derived, never claimed:
 * - unpaid → "proforma" (not a tax invoice);
 * - paid → "tax_invoice_pending_erp": a valid tax invoice must come from the ERP, which is not connected.
 */
const documentType = (paymentStatus: string) => (paymentStatus === "paid" ? "tax_invoice_pending_erp" : "proforma");

const InvoiceQuery = z.object({
  status: z.enum(["proforma", "tax_invoice_pending_erp"]).optional(),
  requested: z.enum(["yes", "no"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  customer: z.string().trim().min(1).max(120).optional(),
  order: z.string().trim().min(1).max(60).optional(),
});

router.get("/admin/invoices", async (req, res) => {
  const q = InvoiceQuery.safeParse(req.query);
  if (!q.success || (q.data.from && q.data.to && q.data.from > q.data.to)) { bad(res); return; }
  const f = q.data;
  const like = (s?: string) => (s ? `%${s.replace(/[\\%_]/g, m => `\\${m}`)}%` : null);
  const { rows } = await pool.query(`SELECT o.id AS "orderId", o.order_number AS "orderNumber", o.created_at AS "createdAt",
      o.customer_name AS "customerName", o.customer_email AS "customerEmail", o.status, o.payment_status AS "paymentStatus",
      o.invoice_requested_at AS "invoiceRequestedAt", o.subtotal::float AS subtotal, o.discount_total::float AS "discountTotal",
      o.vat_total::float AS "vatTotal", o.total::float AS total
    FROM orders o
    WHERE ($1::text IS NULL OR ($1 = 'tax_invoice_pending_erp') = (o.payment_status = 'paid'))
      AND ($2::text IS NULL OR ($2 = 'yes') = (o.invoice_requested_at IS NOT NULL))
      AND ($3::date IS NULL OR o.created_at >= $3::date) AND ($4::date IS NULL OR o.created_at < $4::date + 1)
      AND ($5::text IS NULL OR o.customer_name ILIKE $5 OR o.customer_email ILIKE $5)
      AND ($6::text IS NULL OR o.order_number ILIKE $6)
    ORDER BY o.id DESC LIMIT 500`,
    [f.status ?? null, f.requested ?? null, f.from ?? null, f.to ?? null, like(f.customer), like(f.order)]);
  await audit("invoice-list", "invoices", `rows-${rows.length}`, slotOf(res));
  res.json(rows.map(r => ({ ...r, documentType: documentType(r.paymentStatus), isTaxInvoice: false })));
});

router.get("/admin/invoices/:orderId", async (req, res) => {
  const id = Number(req.params.orderId);
  if (!Number.isSafeInteger(id) || id < 1) { bad(res); return; }
  const o = (await pool.query(`SELECT id AS "orderId", order_number AS "orderNumber", created_at AS "createdAt", customer_name AS "customerName",
      customer_email AS "customerEmail", customer_phone AS "customerPhone", shipping_address AS "shippingAddress", status,
      payment_status AS "paymentStatus", invoice_requested_at AS "invoiceRequestedAt", subtotal::float, discount_total::float AS "discountTotal",
      taxable_base::float AS "taxableBase", vat_total::float AS "vatTotal", shipping_total::float AS "shippingTotal", total::float,
      discount_snapshot AS "discountSnapshot" FROM orders WHERE id = $1`, [id])).rows[0];
  if (!o) { res.sendStatus(404); return; }
  const items = (await pool.query(`SELECT id, product_id AS "productId", variant_id AS "variantId", product_name AS "productName",
      product_sku AS "productSku", barcode, pack_label AS "packLabel", quantity, price::float, subtotal::float,
      discount_amount::float AS "discountAmount", vat_rate::float AS "vatRate", price_tax_inclusion AS "priceTaxInclusion",
      vat_amount::float AS "vatAmount", line_total::float AS "lineTotal" FROM order_items WHERE order_id = $1 ORDER BY id`, [id])).rows;
  await audit("invoice-read", "invoices", "ok", slotOf(res));
  res.json({ ...o, documentType: documentType(o.paymentStatus), isTaxInvoice: false, items });
});

/**
 * Inventory view. NULL stock is reported as "unknown", never 0. Packs have no stock column: their stock is unknown
 * until Smart Life (the intended stock source) is connected. No sync has ever run, so sync state is "not_synced".
 */
router.get("/admin/inventory", async (_req, res) => {
  const products = (await pool.query(`SELECT p.id, p.name_en AS "nameEn", p.name_ar AS "nameAr", p.status, p.sku, p.barcode,
      p.stock_qty AS "stockQty", p.in_stock AS "inStock", c.name AS category
    FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id`)).rows;
  const variants = (await pool.query(`SELECT id, product_id AS "productId", pack_label AS "packLabel", barcode, active,
      available_for_sale AS "availableForSale" FROM product_variants ORDER BY product_id, sort_order, id`)).rows;
  const lastSync = (await pool.query(`SELECT max(updated_at) AS at FROM erp_sync_jobs WHERE entity IN ('product','stock') AND status = 'reconciled'`)).rows[0].at;
  const source = { system: "smartlife", connected: false, label: "Smart Life ERP (not connected)" };
  const state = (qty: number | null) => (qty == null ? "unknown" : "manual");
  res.json({
    source, lastSync, syncState: lastSync ? "synced" : "not_synced",
    rows: products.flatMap(p => {
      const packs = variants.filter(v => v.productId === p.id);
      const parent = { kind: "product", productId: p.id, variantId: null, nameEn: p.nameEn, nameAr: p.nameAr, packLabel: null, status: p.status,
        category: p.category, sku: p.sku, barcode: p.barcode, stockQty: p.stockQty, inStock: p.inStock, stockState: state(p.stockQty),
        availableForSale: null, lastSync: null, syncState: "not_synced" };
      return [parent, ...packs.map(v => ({ kind: "variant", productId: p.id, variantId: v.id, nameEn: p.nameEn, nameAr: p.nameAr, packLabel: v.packLabel,
        status: p.status, category: p.category, sku: null, barcode: v.barcode, stockQty: null, inStock: null, stockState: "unknown",
        availableForSale: v.availableForSale, active: v.active, lastSync: null, syncState: "not_synced" }))];
    }),
  });
});

// ------------------------------------------------------------ warranty (Admin-managed; only approved text is public)
const Warranty = z.object({
  brand: z.string().trim().min(2).max(60),
  scope: z.string().trim().min(2).max(120),
  termsAr: z.string().trim().min(5).max(4000),
  termsEn: z.string().trim().min(5).max(4000),
  approved: z.boolean().default(false),
}).strict();

router.get("/admin/warranty", async (_req, res) => {
  const { rows } = await pool.query(`SELECT id, brand, scope, terms_ar AS "termsAr", terms_en AS "termsEn", approved, updated_at AS "updatedAt"
    FROM warranty_entries ORDER BY id`);
  res.json(rows);
});
router.post("/admin/warranty", async (req, res) => {
  const b = Warranty.safeParse(req.body);
  if (!b.success) { bad(res); return; }
  const { rows } = await pool.query(`INSERT INTO warranty_entries(brand, scope, terms_ar, terms_en, approved) VALUES($1,$2,$3,$4,$5) RETURNING id`,
    [b.data.brand, b.data.scope, b.data.termsAr, b.data.termsEn, b.data.approved]);
  await audit("warranty-create", "warranty", b.data.approved ? "approved" : "draft", slotOf(res));
  res.status(201).json({ id: rows[0].id });
});
router.patch("/admin/warranty/:id", async (req, res) => {
  const id = Number(req.params.id);
  const b = Warranty.partial().strict().safeParse(req.body);
  if (!b.success || !Number.isSafeInteger(id)) { bad(res); return; }
  const d = b.data;
  const { rowCount } = await pool.query(`UPDATE warranty_entries SET brand = coalesce($2, brand), scope = coalesce($3, scope),
      terms_ar = coalesce($4, terms_ar), terms_en = coalesce($5, terms_en), approved = coalesce($6, approved), updated_at = now() WHERE id = $1`,
    [id, d.brand ?? null, d.scope ?? null, d.termsAr ?? null, d.termsEn ?? null, d.approved ?? null]);
  if (!rowCount) { res.sendStatus(404); return; }
  await audit("warranty-edit", "warranty", "changed", slotOf(res));
  res.json({ id });
});

export default router;
