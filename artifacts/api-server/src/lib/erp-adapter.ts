import { createHash } from "node:crypto";

export type FieldOwner = "futuremed" | "erp";
export type OwnershipMapping = Record<"content" | "media" | "categories" | "compatibility" | "price" | "stock" | "tax" | "invoices" | "settlement", FieldOwner>;
export const proposedOwnership: OwnershipMapping = {
  content: "futuremed", media: "futuremed", categories: "futuremed", compatibility: "futuremed",
  price: "erp", stock: "erp", tax: "erp", invoices: "erp", settlement: "erp",
};
export interface ErpOrder {
  externalId: string;
  revision: number;
  lines: { externalProductId: string; quantity: number; unitPriceMinor: number }[];
}
export interface ErpAdapter {
  status(): { connected: boolean; mode: "dry-run"; docsUrl: string };
  previewOrder(order: ErpOrder): { idempotencyKey: string; lineCount: number; totalMinor: number; sent: false };
  sendOrder(order: ErpOrder): Promise<never>;
}
/** Official docs observed at https://smarterp.top/doc on 2026-11-24.
 * v1.0 uses company/token, form-encoded POSTs, and error/msg envelopes.
 * No HTTP transport is present: credentials alone cannot enable live writes.
 */
export class SmartLifeDryRunAdapter implements ErpAdapter {
  status() { return { connected: false, mode: "dry-run" as const, docsUrl: "https://smarterp.top/doc" }; }
  previewOrder(order: ErpOrder) {
    if (!order.externalId || !Number.isSafeInteger(order.revision) || order.revision < 0 || !order.lines.length)
      throw new Error("Invalid order identity");
    let totalMinor = 0;
    for (const line of order.lines) {
      if (!line.externalProductId || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
          !Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) throw new Error("Unverified commercial data");
      totalMinor += line.quantity * line.unitPriceMinor;
      if (!Number.isSafeInteger(totalMinor)) throw new Error("Amount overflow");
    }
    const idempotencyKey = createHash("sha256").update(JSON.stringify(["smartlife", order.externalId, order.revision])).digest("hex");
    return { idempotencyKey, lineCount: order.lines.length, totalMinor, sent: false as const };
  }
  async sendOrder(_order: ErpOrder): Promise<never> {
    throw new Error("Live ERP writes are disabled; owner approval and tenant verification required");
  }
}
