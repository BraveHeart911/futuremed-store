# Futuremed — focused responsive homepage hero refinement

Date: 2026-11-26. Development only. This is a homepage layout change, not another integration or a general redesign.

## Scope and rollback

- Inspected the actual running homepage at 1410×814 before editing.
- Saved local rollback tag `rollback/pre-hero-layout-20261126` at `b2a1fa03d2b11e25ed7fa249495aecabed395927`.
- Worked on local branch `claude/hero-responsive-layout`.
- `main` remains at `47dc96be7a57b66f0c48270500bceae3818cd250`.
- No merge, remote push, Production access, product publication or deployment.
- Only two application files changed: `src/components/home/HeroSection.tsx` and two homepage-scoped CSS rules in `src/index.css`, under `artifacts/fmc-store`.
- Header/logo, navigation, four service shortcuts, six curated category tiles, all other pages and the shared `FilmPlayer` are unchanged.
- Test-only changes: new read-only layout/matrix script and an optional evidence-output path on the existing read-only media acceptance script.

The earlier broad integration's outstanding guest-checkout acceptance was **not resumed** by this focused request.

## Exact layout changes

- At **1024px and above**: a vertically centered two-column layout, 37% copy / 63% video of the space between gutters. In Arabic, text is on the right and film on the left; English mirrors naturally through logical grid placement.
- At **1280–1440px**: the hero is **472.75px high**. The full video frame is approximately **740.89×416.75px**, with 28px top/bottom padding.
- At 1024px the hero is 400px high. At 768px and below, the video is edge-to-edge above compact copy/actions. No forced side-by-side layout on portrait iPad.
- Removed the old viewport-height-driven centered-video width, blurred poster wash, decorative viewfinder corners, heavy shadow and stacked desktop title/actions.
- Reduced desktop headline to 30–32px while preserving the exact Arabic headline **مستهلكات وصيانة أجهزة الليزر الطبية**, its English translation and existing factual supporting copy. Phone supporting-copy visibility stays compact, as before.
- Shop and Maintenance remain working links. Both buttons stay on one row, are at least 48px high and can wrap an English label at narrow widths rather than overflow. Added high-contrast, unclipped keyboard focus outlines scoped to these two buttons.
- No header logo resizing was needed; its actual full lockup remains unchanged.

## Measured before/after

Actual-video screenshots and measurements were captured from the running Development app with optional analytics denied, not from a hand-built mockup.

| Width/language | Before hero | After hero | Before category heading Y | After category heading Y |
|---|---:|---:|---:|---:|
| 1410 AR | 762.98px | 472.75px | 963.98px | 673.75px |
| 1410 EN | 842.98px | 472.75px | 1043.98px | 673.75px |
| 375 AR | 371.25px | 363.25px | 545.62px | 537.62px |
| 375 EN | 371.25px | 363.25px | 560px | 552px |
| 768 AR | 596.34px | 607px | 797.34px | 808px |
| 768 EN | 683.69px | 631px | 892.94px | 840.25px |

At 1410×814 the complete service row ends at Y=625.75 and the category heading begins at Y=673.75. Both are visible in the first viewport. The portrait iPad Arabic hero is about 11px taller because the complete 16:9 video now fills all 768px rather than a 720px inset; the category heading remains visible at 768×1024.

## Video and artwork integrity

- All 12 hero manifest entries — original master, existing optimized playback variants, poster, backup files and their metadata — matched before and after.
- Original `FMC_Hero_Final.mp4` SHA-256 remains `35381744c3ddc9d14ee67dcd5480486670fc62f422618d306a035b6fb8413fa0`.
- All 81 existing files under public category-art/product-images were fingerprinted and remained identical.
- No footage, poster, image, color, product/logo region, audio or sequence was regenerated or replaced.
- Real Chromium checks confirmed intrinsic 16:9 media inside exact 16:9 boxes with `object-fit: contain`; no aspect mismatch, stretch, crop or added letterboxing. No copy/action overlays were added to the film.
- Existing muted autoplay, playsinline, loop, pause/play, reduced motion, offscreen pause and visibility event logic are unchanged.
- The source's hard cut remains. **Native looping is not claimed to be visually seamless.**

## Read-only tests

| Check | Result |
|---|---|
| Existing full workspace `pnpm run typecheck` | PASS |
| Frontend local build | PASS; existing large-chunk warning remains; no deployment |
| Before browser captures | PASS — 6 views: AR/EN × 375×844, 768×1024, 1410×814 |
| After real-video matrix | PASS — 18 views: AR/EN × 320/375/390/430/768/1024/1280/1410/1440 |
| Full frame, intrinsic ratio, overflow, touch targets | PASS in all 18 views |
| Desktop mirroring, vertical centering, 63% media share, height | PASS |
| All four service shortcuts and six category tiles retained | PASS |
| Existing media acceptance script | PASS — 14 AR/EN reduced-motion/full-frame checks; actual playback, controls, loop, offscreen pause/resume |
| Interactive guest browser journey | PASS — actual Shop/Maintenance navigation by keyboard/pointer and Back, visible focus, pause/play, persistent user pause after scrolling, AR/EN mirroring |
| Safe-area/overlap check | PASS — 8 mobile views, fixed bottom navigation does not cover the hero; reserved page padding covers navigation height |
| API write attempts | 0 in instrumented layout/safe-area/interactive tests; analytics consent denied before render |
| Background-tab visibility | **SIMULATED ONLY** — hidden/visible events pause/resume; actual background visibility was not available in headless Chromium |
| Physical iOS notch/native Safari | **NOT RUN** — emulated Chromium viewports, not physical-device certification |

The interactive tester requested 390px but its browser reported a 375px media width; the independent 18-view real-video matrix separately verifies the actual 390px viewport. The interactive tester's reduced-motion capture was mobile; the existing media suite separately covers desktop reduced motion.

No admin sign-in, form submission, cart mutation, order creation, media upload, provider call, schema push, import or seed was performed. No dependencies or paid services were added.

## Data integrity and the one runtime difference

- Deterministic read-only fingerprints were taken before and after, in UTC with stable C collation across all 35 tables.
- **All 34 non-analytics tables are identical.** Commercial values, stock, tax data, variants, images, publication flags, user/admin accounts, sessions, audit history and real orders did not change.
- Counts remain **15 Draft products, 6 categories, 69 media, 9 variants, 24 mappings, 2 Super Admins and 0 real orders**.
- The full database fingerprint is **not entirely identical**: analytics contains **3 additional `page_view` events (58 → 61)** from visitor/session pairs already present before this request, while preview/HMR was active. A separate deterministic fingerprint over the original 58 rows matches exactly. No earlier analytics record was edited or deleted.
- The tests sent no mutating requests. These runtime analytics append events are disclosed rather than deleted to manufacture a matching fingerprint. No application analytics behavior was altered.
- Customer OTP, payments, ERP, referrals and guest wallet redemption remain in their previous inactive/unconfigured states.

## Evidence and review

Evidence is in `generated-artifacts/hero-responsive/` (ignored by Git/deployment and blocked from direct Vite filesystem access). The downloadable report embeds representative before/after screenshots; the evidence archive includes all viewport captures, measurements and test results, but no database dump, account credentials, raw database rows or private schema.

The Development preview remains available for owner review. No further design changes outside this request were made.
