---
name: Commercial phase boundaries
description: Guest purchase and invoice limitations pending verified payment integration
---
Keep payment-unavailable checkout honest: unpaid order requests are not successful payments, and downloadable unpaid documents are proforma invoices, not tax invoices.

**Why:** The user explicitly prohibited presenting mock payments as real. No verified payment-provider integration or tax-invoice business details were supplied for this phase.

**How to apply:** Future payment activation must establish server-side verification before paid status, and invoice wording must reflect actual payment/tax capabilities. Preserve guest browsing and checkout alongside any customer authentication. Never infer historical order ownership from matching contact details.