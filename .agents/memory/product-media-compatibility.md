---
name: Product media compatibility
description: Preservation constraint for legacy product images during media expansion
---
Preserve legacy imageUrl values when editing relational product media; do not silently migrate or overwrite them.

**Why:** The user explicitly required non-destructive compatibility for existing catalog data while preparing images for future 360/3D assets.

**How to apply:** Treat media edits as separate from legacy image data. Keep fallback compatibility and test legacy-only products when changing galleries or media responses.

The owner approved importing the first seven supplied PNGs as bundled application assets and linking them to drafts, accepting that the asset URLs are publicly accessible independently of product publication.

**Why:** No persistent upload service was configured, and the owner did not authorize adding one. These are repository-owned assets, not temporary runtime uploads.