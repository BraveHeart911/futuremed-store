---
name: Approved hero film master
description: Rules for the owner-approved homepage hero video and its delivery copies.
---
The owner-approved hero film's master is kept byte-identical; the site serves only derived delivery copies (same frames, sequence, colours). Never regenerate, edit or replace scenes.

**Why:** the owner approved it as final and said to preserve content, sequence, colours, branding and equipment.

**How to apply:** if delivery formats change, re-derive from the master and confirm frame count and SSIM. Keep the previous hero backup. A `<source media=...>` that does not match fires `error`, so the video-level fallback must check `video.error`/NETWORK_NO_SOURCE, not fire on any error.

The approved source has a hard-cut ending. Native loop playback must not be described as visually seamless.
**Why:** the owner explicitly requires the footage to stay byte-identical and the source cut to be reported honestly.
**How to apply:** layout-only hero refinements preserve all existing master/playback/poster/backup files and playback logic; verify their hashes rather than editing footage to hide the cut.
