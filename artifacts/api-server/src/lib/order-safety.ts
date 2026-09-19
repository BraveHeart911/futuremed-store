export type PurchasableCartLine = {
  productId: number;
  productName: string | null;
  productSku: string | null;
  price: string | null;
  inStock: boolean | null;
  stockQty: number | null;
  quantity: number;
};

export function validateAndPriceLines(lines: PurchasableCartLine[]) {
  if (lines.length === 0) throw new Error("Cart is empty");
  const items = lines.map((line) => {
    if (
      !line.productName ||
      !line.productSku ||
      line.price == null ||
      line.inStock !== true ||
      line.stockQty == null ||
      line.quantity < 1 ||
      line.quantity > line.stockQty
    ) {
      throw new Error(`Product ${line.productId} is unavailable in the requested quantity`);
    }
    const price = Number(line.price);
    if (!Number.isFinite(price) || price < 0) throw new Error(`Product ${line.productId} has an invalid price`);
    return {
      productId: line.productId,
      productName: line.productName,
      productSku: line.productSku,
      quantity: line.quantity,
      price,
      subtotal: price * line.quantity,
    };
  });
  return { items, total: items.reduce((sum, item) => sum + item.subtotal, 0) };
}

export function hasSubmittedPaymentClaim(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return (
    (value.moyasarPaymentId !== undefined && value.moyasarPaymentId !== null && value.moyasarPaymentId !== "") ||
    value.paymentStatus !== undefined ||
    value.paid !== undefined
  );
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}