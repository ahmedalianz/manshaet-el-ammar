# Anonymous service reviews

Signed-in customers submit 1–5 stars and an optional comment (up to 1,000 characters). One review per user/service; all first submissions and edits need admin approval. An approved version remains visible while an edit is pending or rejected. Users can delete their review. Owners cannot review their own service.

## Privacy and moderation

- `serviceReviews/{sha256(serviceId + NUL + uid)}`: private author UID, authenticated email, profile display name, pending/approved revisions, reason and moderation timestamps. Only the author/admin can read it. All client writes are denied.
- `publishedReviews/{randomUUID}`: serviceId, rating, comment, publishedAt only. Readable while the service exists publicly. No author identifier is exposed.
- `reviewSummaries/{serviceId}`: trusted rating sum/count, mirrored to published/archived service documents. Client writes are denied. Admins cannot directly change service aggregate fields.
- Admin dashboard → تقييمات الخدمات. Approve, reject with reason, or remove a published review with reason. Decisions are revision checked; retries do not double-count.
- The admin queue uses compact themed cards and selected-state status filters, a virtualized list with existing 20-review pages, pull-to-refresh and explicit Load More. The moderation dialog lives outside the list so scrolling does not discard a reason draft or in-flight decision. Author email/UID and service ID are expandable private details. Rejection/removal reason input appears only after selecting that action; star-only reviews remain available to moderate. A saved decision whose refresh fails offers refresh-only retry rather than sending the decision again. No extra identity or count queries were added.

## Worker API

Firebase bearer authentication required on every endpoint:

- `GET /v1/services/:serviceId/review` → `{review}` for the current user.
- `POST /v1/services/:serviceId/review` with `{rating, comment?, revision}` (revision 0 for new review).
- `DELETE /v1/services/:serviceId/review` removes the current user's review and public contribution.
- Admin-only `POST /v1/reviews/:privateId` with `{decision: 'approve'|'reject'|'remove', revision, reason?}`.

Ratings and approved projections change atomically. Conflicting decisions return 409; refresh and retry. Account deletion removes authored reviews in retryable batches. Permanent service deletion uses the existing scheduled cleanup job to remove retained reviews; public reads are denied as soon as the service is removed. Unpublishing hides reviews and preserves them for restoration.

## Release order

1. Deploy Firestore rules and indexes: `npx firebase-tools deploy --only firestore:rules,firestore:indexes`. Wait for composite indexes to finish building.
2. Deploy the photo Worker from `backend/photo-worker`: `npm run deploy`.
3. Publish the compatibility-checked Android OTA from the repo root: `npm run update:play:android -- --message "Service reviews with admin approval"`.

No dependencies or native modules were added. Verify native compatibility with `npm run check:play:android` before publishing. Nothing is automatically deployed by implementing this feature.
