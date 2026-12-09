# Informatics UNT content

`import_bundle.py` validates source hashes, typed questions, source images and version-bound editorial reviews before an atomic import. It is read-only unless `--apply` is passed; publishing additionally requires `--publish` and an explicitly selected `DATABASE_URL`. Reimporting the same bundle creates no duplicate questions or versions.

The 66 originals, generated images, reviewed answer keys and private editorial scripts are deliberately excluded from the public Git repository. The release package in persistent storage contains `bundle.json`, `report.json`, `visual-audit.json` and `editorial.tar.gz`. The editorial archive includes the curation code, source inventory and extracted units needed to reproduce this version. Restore its files relative to the repository root and restore `objects/` to `informatics_import/prepared/storage/objects/` before rebuilding. Reviews are attributed to Codex, not a teacher.

Runtime objects live in `CONTENT_STORAGE_DIR` (the backend defaults to `/app/storage/content` when started from `/app`). Original documents and complete test pages with answer markings remain private; only published, referenced lesson/question images are available through the authenticated asset route.

## Validate and import

From the repository root with backend dependencies installed:

```sh
PYTHONPATH=backend:. python -m informatics_import.import_bundle \
  --bundle /private/release/bundle.json --source-storage /private/content
```

Set `DATABASE_URL` and `CONTENT_STORAGE_DIR` for the intended environment, then add `--apply --publish` after validation. Never use the preview database URL for production or assume that successful local validation has published anything.

## Backup and restore

`deploy/backup.sh` writes a complete directory containing `database.dump`, `storage.tar.gz`, `library.tar.gz`, the backend image ID, checkout revision and `SHA256SUMS`. Run `sha256sum -c SHA256SUMS` before restoring. Restore the database with `pg_restore --no-owner --no-privileges` into a new, isolated PostgreSQL 16 database, and extract storage and library archives into separate empty directories. Check every `ContentSource` and `ContentAsset` hash against the extracted content directory before replacing live storage. Do not point a restoration rehearsal at the production database.

The previous database backup, frontend build and backend image are retained during rollout. Prefer hiding the Informatics subject if an editorial issue is discovered; this preserves student history. Restoring a production database would discard newer student activity and needs a separately considered recovery decision.

## Verification

The portable synthetic fixture under `backend/tests/fixtures/learning/` exercises images, more than four options, multiple choice, multiline answers, immutable attempt history, exposure rules, deadlines, Tutor citations and rich admin export without distributing the source package. `preview_check.py` exercises the real student UI against a local preview; it does not invoke an external model.
