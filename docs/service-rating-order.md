# Service rating order

Public home, services and category pages sort by approved average descending, approved review count descending, publication date descending, then document ID descending. Unrated services have zero totals and stay visible after rated services. Matching services in the main search use average/count before textual relevance. Offline listings retain their rating totals and follow the same client comparator. Category suggestions retain their existing relevance ordering.

Firestore performs the global ordering before the 20-record page limit. Cursors include the rating average/count, timestamp and document ID; the persistent query cache version changes to discard obsolete publication-only cursors.

## Release sequence

1. Deploy `firestore.indexes.json` and wait for both new provider indexes to be ready.
2. Deploy the updated Worker so approval, replacement and deletion maintain `ratingAverage` atomically with the existing sum/count.
3. Preview `node scripts/backfill-rating-order.mjs`; apply with `--apply`. This fills ranking defaults on existing published and archived services. It uses update-time preconditions to avoid overwriting concurrent changes. Re-running is safe.
4. Deploy the updated rules, then release the app update and update admin installations promptly: older admin app versions do not preserve the new aggregate field when replacing a service document.

Do not release the new ordered queries before backfilling: Firestore excludes documents missing an ordered field. Production preparation is complete: both ranking indexes are READY, Worker version `376bdbdd-ad42-4ce1-81f6-e4688ae878e0` and rules are deployed, and all 93 published services have ranking fields. The live global query and all 18 populated category queries returned every expected service in the correct order. A second backfill preview reported zero remaining updates. The already queued version-code-9 build predates these ranking changes; publish a separate compatible OTA or include them in a subsequent build.

## Required publication fields — December 16, 2026

Two subsequent publications lacked rating fields and were excluded by the public ordering despite appearing in admin. Repaired their ranking defaults using the guarded backfill. Production rules now require a timestamp `publishedAt` and explicit valid numeric `ratingAverage`, integer `ratingCount` and integer `ratingSum` for every provider create/update and archive write. Removing required fields or publishing an incomplete record is denied, including from older admin clients. Atomic request approval plus malformed publication fails together, leaving the request pending. Existing protected rating totals and ownership checks remain in place; the additional validator performs no document reads.

Current approval, direct admin creation/edit, unpublish and restore code already writes/preserves these fields. Regression assertions cover defaults on new/approved/restored services, preserving existing totals, rejected missing-field writes, atomic failure and complete ordered pagination. All 77 rules tests, 39 targeted repository/pagination/rating tests, lint and typecheck passed. Deployed the guard to `manshyat-amar`; the post-deploy backfill updated zero records. Anonymous ordered public query returned all 95 services, including مهندسة هاجر منصور. No client OTA or new binary was required for this guard.
