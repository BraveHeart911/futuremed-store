---
name: Variant and tax commerce rules
description: Owner-set rules for pack variants, VAT treatment, and the admin-auth e2e rate-limit quirk.
---
- Tax treatment (inclusive/exclusive) is the owner's decision; it stays "unspecified" until they choose. 15% items with unspecified treatment must never publish or check out; never default it.
  **Why:** owner forbade guessing VAT. **How to apply:** never set price_tax_inclusion in data scripts.
- Variant available_for_sale stays NULL (unknown) until the owner confirms; products with packs therefore cannot publish. That is intended, not a bug.
- Pack products: parent price/barcode must stay NULL; price/barcode live on the variant. Barcodes never appear in public responses.
- test:admin-auth runs against the live dev API; running it twice in a row trips the in-memory login limiter (429) and fails browser tests. Restart the API workflow between runs.
