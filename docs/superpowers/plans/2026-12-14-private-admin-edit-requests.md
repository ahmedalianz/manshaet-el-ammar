# Private admin edit requests

Approved scope: admin requests corrections with a required private comment; provider sees محتاجة تعديل in خدماتي and resubmits; published data stays visible. No native modules or permissions, compatible with OTA.

Architecture: retain rejected request lifecycle for backwards compatibility, add correctionRequested metadata only on private serviceRequests. Pending requests are returned with this marker. For published services without a pending request, append a private correction record without changing public data or submission slots. Existing owner-only request reads and admin-only writes protect comments. New submissions supersede old attention records. Keep rejection separate in wording and actions.

- [x] Add transactional repository operations and tests for stale requests, validation, pending/photo preservation and published visibility.
- [x] Map private metadata into owner listings and review notices; clear attention when a newer request exists.
- [x] Add reusable admin comment dialog on request and published-service screens; show provider comment and attention badge/filter.
- [x] Verify focused moderation, privacy, resubmission and UI tests; lint and typecheck. No production data changes or OTA publishing.

Verification: focused repository, mapping, owner-state, My Services, admin UI, form-resubmission and review-notice tests pass. Firebase emulator privacy and resubmission tests pass under existing rules. No dependencies, native configuration, indexes or security rules changed. No live service decisions made and no OTA update published.
