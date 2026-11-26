---
name: Approved hero film master
description: Rules for the owner-approved homepage hero video and its delivery copies.
---
Keep the original approved hero master and its delivery copies byte-identical as rollback/reference assets. The owner subsequently authorized a corrected homepage film: corrected treatment, unchanged original product showcase, corrected GentleLase maintenance, corrected Spectra XT maintenance.

**Why:** the owner's final uploaded correction instructions superseded the earlier three-clips-only choice and expressly required preserving the existing product showcase.

**How to apply:** use the corrected film on the homepage only; do not silently change the maintenance page's shared player source. Preserve all showcase decoded frames in the lossless corrected master, not merely a rounded five-second excerpt. Delivery encodes may compress/downscale but must not crop, distort or add effects. Keep previous assets and backups. A `<source media=...>` that does not match fires `error`, so the video-level fallback must check `video.error`/NETWORK_NO_SOURCE, not fire on any error.

The approved source has a hard-cut ending. Native loop playback must not be described as visually seamless.
**Why:** the owner explicitly requires the footage to stay byte-identical and the source cut to be reported honestly.
**How to apply:** layout-only refinements preserve the currently approved footage and playback logic; verify hashes rather than editing footage to hide a cut.
