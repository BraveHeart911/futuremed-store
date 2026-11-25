---
name: Uploaded media storage
description: Why admin product uploads live in Postgres and what must stay true when touching them.
---
Admin-uploaded product images and GLB models are stored in the database, not App Storage.
**Why:** the owner forbade any new paid storage without explicit authorization (2026-11-25). App Storage remains an offered option.
**How to apply:** keep draft files admin-only; delete orphaned files only after new media rows are inserted in the same transaction (deleting first removed a freshly uploaded GLB); never move to App Storage without owner approval.
