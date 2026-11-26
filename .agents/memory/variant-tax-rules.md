---
name: Variant and tax commerce rules
description: Owner-set rules for pack variants, VAT treatment, and the admin-auth e2e rate-limit quirk.
---
- Owner decided on 2026-11-25: ALL Smart Life sale prices are VAT-EXCLUSIVE; VAT is added on top at checkout/invoice, after discounts. Applied to the 15 drafts + 9 packs.
  **Why:** owner's explicit decision. **How to apply:** new Smart Life imports get treatment "exclusive"; VAT RATES are still never guessed — NULL rate (e.g. 45/47/48) stays NULL and blocks checkout. Products not from Smart Life keep "unspecified" until the owner says otherwise.
- Variant available_for_sale stays NULL (unknown) until the owner confirms. Unknown availability blocks purchasing, not deliberate catalog-only publication.
  **Why:** the owner explicitly separated catalog visibility from commercial readiness. **How to apply:** show pack contents and known prices without pretending unknown packs are saleable; checkout must still validate the selected pack and parent stock.
- Pack products: parent price/barcode must stay NULL; price/barcode live on the variant. Barcodes never appear in public responses.
- test:admin-auth runs against the live dev API; running it twice in a row trips the in-memory login limiter (429) and fails browser tests. Restart the API workflow between runs.
