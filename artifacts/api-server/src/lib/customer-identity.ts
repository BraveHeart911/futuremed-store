import type { Request } from "express";

/**
 * The ONLY source of a company/customer reference on an order.
 * Identity must come from a verified customer session issued by a configured auth provider.
 * No provider is configured yet (customer auth is disabled), so every checkout is a guest checkout.
 * Submitted email, phone or name are never used to infer identity, and guests get no order history.
 */
export interface VerifiedIdentity { companyId: number | null; customerUserId: number | null; verified: boolean }

export const CUSTOMER_AUTH_PROVIDER_CONFIGURED = false;

export function verifiedOrderIdentity(_req: Request): VerifiedIdentity {
  // Pending dependency: wire the customer session here once an auth provider is chosen and enabled.
  return { companyId: null, customerUserId: null, verified: false };
}
