---
name: Catalog draft boundaries
description: User-authorized catalog scope, unknown product data, and preservation requirements.
---

Unknown commercial data must remain unknown, not placeholder SKU values, zero prices, zero inventory, or assumed availability. New products are prepared as drafts and must remain outside all customer catalog and purchase paths until explicitly published after validation.

**Why:** The user is preparing a real medical-supply catalog from names only and explicitly prohibited invented specifications, uses, or compatibility beyond those names.

**How to apply:** Preserve existing published products, prices, legacy images, relational media and orders. Require confirmed commercial fields and a valid product image for publishing new drafts. Do not use Hero imagery or substitute images when original product attachments cannot be confidently identified.

The user authorized 2D images first and GLB later, but not a 3D viewer, videos, authentication features, new paid/external storage, or production publishing for this phase.

**Why:** This phase prepares unpublished catalog records, not an expanded storefront or infrastructure purchase.

**How to apply:** Use existing suitable persistent storage only; otherwise keep image URLs and surface the storage decision. Keep development changes separate from production. A future production schema rollout needs deliberate legacy publication handling: directly applying a new draft default to existing rows could hide the published catalog.
