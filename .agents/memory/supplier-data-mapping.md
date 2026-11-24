---
name: Supplier data mapping rules
description: Owner rules for applying Smart Life workbook data to catalog products and variants.
---
Owner decisions (2026-11-24): prices/barcodes come from Smart Life; Distance Gauge packs are variants of each size product; VAT copied exactly (0% or 15%).
Barcodes are TEXT (leading zeros matter, e.g. 04843665). SKU, stock, cost, availability and VAT-inclusion are not in the source: keep NULL / 'unspecified', never 0 or guessed.
Ambiguous matches (Dual DI Filter, Handpiece Cover DCD) stay as NEEDS_OWNER_CONFIRMATION candidates; iDCD Cryogen must never reuse Candela Cryogen values; 18 mm gauge is excluded from the catalog.

**Why:** owner explicitly forbade inferring commercial data or merging near-matches.
**How to apply:** only promote a candidate to product fields after the owner confirms it; record every decision in the mapping table.
