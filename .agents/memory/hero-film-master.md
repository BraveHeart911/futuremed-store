---
name: Approved hero film master
description: Rules for the owner-approved homepage hero video and its delivery copies.
---
Keep the original approved hero master and previous delivery copies byte-identical as rollback/reference assets. The owner explicitly authorized replacing only the product-showcase segment with their supplied five-second clip, not replacing the whole hero. Preserve both existing maintenance scenes during showcase-only updates. The separate request to remove people without inventing hidden equipment remains unresolved.

**Why:** the owner selected “Replace product showcase segment” rather than replacing the entire hero. The supplied replacement already includes the red-cap canister; the approved homepage layout and other footage remain protected.

**How to apply:** use the supplied replacement without extra product overlays or unrequested visual changes. Stop a specific media edit if exact references are unavailable; never reconstruct an occluded machine by guessing or substitute a generic device. Delivery encodes may compress/downscale but must not crop or distort. Keep previous assets and backups. A `<source media=...>` that does not match fires `error`, so the video-level fallback must check `video.error`/NETWORK_NO_SOURCE, not fire on any error.

The approved source has a hard-cut ending. Native loop playback must not be described as visually seamless.
**Why:** the owner explicitly requires the footage to stay byte-identical and the source cut to be reported honestly.
**How to apply:** layout-only refinements preserve the currently approved footage and playback logic; verify hashes rather than editing footage to hide a cut.
