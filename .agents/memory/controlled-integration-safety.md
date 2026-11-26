---
name: Controlled refinement integration
description: Owner boundaries for integrating externally supplied design refinements into Futuremed.
---
Integrate external refinements path by path on a separate local branch after a verified rollback checkpoint and a database backup restored successfully into a disposable PostgreSQL instance.
**Why:** the owner requires all existing catalog, commercial, admin, security, historical and approved-media data to survive design updates unchanged.
**How to apply:** disable automatic schema-sync hooks before switching branches. Never run schema pushes, seeds or imports against existing Development without explicit approval; any required schema change must be tested in isolation and then stop for owner approval. No main merge, GitHub push, Production access, product publication, paid services or deployment without explicit approval. The existing database-based upload storage must remain.

Git/deployment ignore files are not a confidentiality boundary for the Development file server.
**Why:** a HEAD-only check found Vite `/@fs` could serve an ignored database backup from the workspace. No body was read; both Vite previews required explicit filesystem denial.
**How to apply:** before saving private backups or staging material, verify every running Vite server blocks direct access to those directories. Keep Vite's default secret-file denials when extending them. Treat any recurrence as a safety-gate failure: contain it and stop for the owner's decision rather than silently claiming acceptance.
