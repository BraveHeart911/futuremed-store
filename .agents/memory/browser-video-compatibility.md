---
name: Browser video compatibility
description: Codec constraints in the preview verification browser.
---

Supply a WebM/VP9 source alongside MP4/H264 for cinematic media.

**Why:** The verification Chromium reported no H264 support even when the MP4 was valid and returned HTTP 200. Its media error triggered a static fallback, concealing the intended motion. VP9 played successfully.

**How to apply:** Verify currentTime advances in the live browser; HTTP success and valid container metadata alone do not prove playback. Preserve a reduced-motion image fallback.

Prefer baseline H.264 before VP9 while retaining both formats.

**Why:** The owner reported horizontal video corruption on another computer when VP9 was preferred. Both originals decoded correctly locally, so the device-specific cause was not confirmed; the source-order change is a compatibility mitigation, not proof of a universal fix.