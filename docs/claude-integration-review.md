# Controlled Claude refinement integration — Development only

Date: 2026-11-26. This report covers the attached reviewed refinement, not an application replacement.

**STATUS: PAUSED — safety gate failed during final verification; immediate containment completed. Not a completed/approved integration.**

## Safety stop and containment

A HEAD-only request to the Development Vite `/@fs` route returned 200 with
`application/octet-stream` and the backup's file size. Git/deployment exclusion
did not prevent the Development file server from serving workspace files.
No backup body or credential values were fetched, printed or attached.
This is an exposure risk; it is **not** proof that another person downloaded a file.

Stopped both Vite preview workflows immediately, explicitly denied backup,
staging, generated-output, original-upload and private workspace directories on
both servers while retaining Vite's default secret-file restrictions, then
restarted only to verify containment. All six tested backup/staging/evidence
requests now return **403**, while the storefront and public category images
still return **200**. The isolated browser environment was stopped and its
synthetic data removed. No further integration or shopper testing was continued.

Per the owner's mandatory stop-on-gate-failure instruction, owner approval is
required before resuming final acceptance. The code remains on the local
integration branch; nothing was merged, pushed, published or deployed.

## Safety and rollback

- Local integration branch: `claude/refined-integration`.
- Original Development HEAD/main: `47dc96be7a57b66f0c48270500bceae3818cd250`.
- Verified local rollback tag: `rollback/pre-claude-integration-20261126`.
- Database backup: `db-backups/futuremed-pre-claude-20261126.dump`, SHA-256 sidecar beside it. Both are excluded from Git and deployment; the backup contains private data and is not a downloadable deliverable.
- Restored the backup into a temporary local PostgreSQL instance. All 35 table fingerprints matched, using UTC timestamps and C collation. Restore verification did not write to Development.
- The existing automatic post-merge schema push was disabled before switching branches. The reference-only package hook/config were not installed or executed. Existing workflows, artifact routing, authentication, secrets, storage, dependencies and database schema were retained.
- No schema push, migrations, imports, seeds, price update, fixture insertion, product publication, admin recreation, main merge, remote push, Production access, paid service or deployment was performed against the existing application.
- Repository remote and visibility were not modified. Remote hosting privacy was not independently queried.

### Rollback procedure

Do not reset, switch branches, restore the database or re-enable hooks automatically. With owner approval:

1. Preserve the current integration branch and its local commit, plus any newer user work.
2. Keep automatic schema-sync hooks disabled. Recover the desired source paths from the rollback tag, or open a separate rollback branch. Do not blindly restore the old `.replit` or post-merge hook, because they contained automatic database synchronization.
3. There were no schema or protected-data changes, so code rollback normally needs **no database restore**.
4. If a database restore is independently required, first back up the current database, verify the backup checksum, restore the saved dump into another disposable instance again, compare it, and request explicit owner approval before replacing any Development data. Never restore to Production.
5. Restart the two existing Development workflows and verify the preview. No remote push, merge or deployment.

## Package/source review

- 483 retained core files passed SHA-256 and size verification in a new, excluded staging directory.
- All 12 optional-media manifest entries matched the existing approved master, playback files and previous backups. No media package was needed, and no approved film was regenerated or replaced.
- Approved hero master SHA-256: `35381744c3ddc9d14ee67dcd5480486670fc62f422618d306a035b6fb8413fa0`.
- All 96 candidate public assets, including category art, branding, original product photographs, poster and maintenance stills, match the supplied hashes after integration.
- Schema, migrations, API contracts/generated types, auth/security implementation and package dependencies were already identical. They were not replaced.
- Applied the reviewed design files explicitly, plus the two small compatible public API enhancements: verified compatibility on product cards and the published primary cart thumbnail. Server-authoritative price/tax/order calculations were not replaced.
- Preserved current files missing from the package. No deletion was inferred from package exclusions.
- Added a compact honest homepage empty/error state, so the refined layout does not silently hide an unpublished catalog.
- Browser testing found misleading login-limit wording; HTTP 429 now gets an explicit bilingual "too many sign-in attempts" message. Rate limits/security behavior were not changed.
- Corrected the old isolated auth fixture to explicitly declare its zero VAT rate and exclusive treatment; it must not rely on a guessed tax default.
- Credential-pattern scan found no matching credentials in candidate source. No tracked `.env`/database-dump/generated-output paths were found; the `.env` filename-history check found none. This is a targeted check, not a claim of a full security audit.

## Delivered design

- Arabic-first RTL and complete English LTR; dark FMC green; authentic full logo at every width.
- Full, uncropped 16:9 hero, separate text panel and two primary actions. Same approved video, muted autoplay, inline playback, loop, pause/play, reduced-motion poster, offscreen pause and visibility handling.
- Four quick actions in one group; six category-art tiles; combined cryogen imagery; Window Holder merchandising without deleting the filtration category; only real published records on public pages.
- Refined shop/filter/search/sort, product cards, gallery/zoom/swipe, pack selection, VAT disclosure, favorites, cart and guest-checkout/invoice foundations.
- Maintenance imagery comes from the same approved film. Candela Gentle all models and Lutronic Spectra including Spectra XT are available. Clarity II has an explicit image placeholder, Coming Soon state and disabled booking.
- Super Admin create/edit/archive/restore, price history, image upload/reorder/primary/replace/remove, optional GLB viewer with rotation/zoom/reset and fallback; existing database-based media storage and private upload protection retained.
- Static bundled product photographs are already public files: direct URLs can return 200 even while their corresponding **product records** are Draft. This was not newly made private and must not be described as private. Product APIs and new private uploaded/model files are separately protected.
- No seamless-loop claim: the approved film has a visible cut at its loop boundary.

## Tests and evidence

Evidence directory (excluded from Git/deployment): `generated-artifacts/claude-integration/`.

| Check | Actual result |
|---|---|
| Full workspace TypeScript check | PASS |
| Local API/frontend build | PASS; existing large-chunk/sourcemap warnings are non-fatal |
| Unit suite | PASS — 37/37 |
| Isolated API integration | PASS — 30/30 |
| Isolated authentication/security/bootstrap | PASS — 27; SKIPPED — 1 permanent-mode precondition, intentionally inapplicable to synthetic accounts |
| Design acceptance, isolated database | PASS — 3/3 |
| Draft pack preview, isolated database | PASS — 54 pack interactions in one test |
| Before screenshots from rollback source | PASS — 42, AR/EN, all seven widths, three pages |
| After public screenshots | PASS — 154, AR/EN, all seven widths, eleven pages |
| Hero browser checks | PASS — 14 full-frame/reduced-motion/RTL-LTR checks plus actual playback, controls, loop and offscreen pause |
| Hidden-tab handling | PASS for explicitly simulated DOM visibility event; not a claim of a physical-device background-tab test |
| Interactive Admin browser journey | PASS — create/edit/reload, price history/VAT preservation, multi-image upload/order/primary/replace/remove, archive/restore, both synthetic admins, private upload 404s |
| GLB browser rendering/rotation/zoom/reset/fallback | PASS — actual locally generated cube rendered with SwiftShader WebGL; camera orbit/radius changed and reset; malformed model fell back to 2D |
| Published-fixture/protected-preview screenshot matrix | PASS — 84 screenshots, six routes × seven widths × AR/EN; no overflow or page errors |
| Maintenance booking browser journey | PASS — Candela AR/mobile and Spectra incl. XT EN/desktop; Clarity disabled and server rejects it |
| Guest shopper/checkout/invoice browser journey | SKIPPED / NOT COMPLETED — cancelled when the safety stop was triggered; earlier API coverage is not a substitute for this browser journey |
| Development private-file containment | Initial FAIL; containment PASS — 403 on both Vite servers, regular storefront/images remain 200 |

The initial permanent-mode auth runner was **not** used. Real admin secrets were removed from isolated test subprocesses. Fixtures run on disposable PostgreSQL instances and separate API/frontend ports, never on existing Development or Production.

Before screenshots were freshly rendered from the rollback-tag frontend, with unchanged shared libraries; they are not historical Claude screenshots. After screenshots include real Development public empty states. Published products, cart/order mutations, admin edits and uploads are confined to isolated synthetic fixtures.

GLB rendering required a separate locally launched Chromium configured for software WebGL because the tester's initial browser had no WebGL. This was an actual rendering/interaction check, not a DOM-only assertion. Image replacement intentionally preserves editable alt text; review the caption when replacing a photograph with different content.

## Data integrity

- Original protected values are unchanged: 15 Draft products (IDs 34–48), 6 categories (IDs 9–14), 69 product-media rows, 9 variants, 24 source mappings, 2 active Super Admins and 0 orders. Unresolved IDs 45/47/48 remain unresolved.
- All 34 non-analytics table fingerprints match byte-for-byte deterministic baselines, including commercial values, media references/order/primary flags, stored blobs, admin accounts, audit records and historical records.
- One runtime `page_view` was appended to analytics (57 → 58) by a visitor/session already present before integration. A deterministic fingerprint over the original 57 rows matches the baseline: no earlier analytics record was altered or deleted. This difference is disclosed, not removed to manufacture equality.
- Schema dump comparison is identical, ignoring pg_dump's random restrict tokens.
- All approved hero/playback/backup hashes remain identical.

## Remaining owner decisions (unchanged)

- Commercial identity/source confirmations for 45/47/48, stock/SKUs/saleable packs and actual VAT rates where missing.
- Authorized Clarity II image and owner-approved warranty terms.
- Customer OTP, live payment and Smart Life providers/credentials remain unconfigured or inactive; referrals and guest wallet redemption remain disabled.
- Keep database-based upload storage; no new storage provider or paid service was introduced.

The Development preview is available for reviewing the applied design, but final acceptance is paused. No merge, push, product publication or deployment is authorized by this delivery.
