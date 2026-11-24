---
name: Admin secret normalization
description: Owner's ADMIN_* email secrets carry surrounding whitespace; login must normalize like bootstrap.
---
The owner's ADMIN_PRIMARY_EMAIL / ADMIN_SECONDARY_EMAIL secrets contain leading/trailing whitespace (as of 2026-11-24).
Bootstrap trims+lowercases; the browser email input strips whitespace; the login API now trims+lowercases before zod validation.

**Why:** before that, direct API logins with the raw secret got a generic 401 while browser logins worked, so permanent-mode e2e failed 12/23.
**How to apply:** any new code path that compares or validates admin emails must apply the same trim+lowercase normalization; never "fix" by editing the secrets yourself.
