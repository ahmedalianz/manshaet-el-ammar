# Android moderation notifications

Use expo-notifications on Android only. Optional permission requested when the provider opens My Services after submitting; explicit enable action permits retry. Web/iOS use a no-op. Keep generic Arabic lock-screen copy and route taps to My Services only after authentication.

Persist pending service/photo notification flags atomically on existing private requests with each decision. Existing admin-only request updates and default-deny rules protect flags/device/delivery records. Worker authenticates token registration/removal and sends only saved owner decisions. Trigger delivery after admin actions; recover from existing hourly scheduled maintenance with bounded queries, lease-based duplicate protection, receipt cleanup and retry limits. No client polling, full history scans, or new inbox.

Detach registered Android device before sign-out, avoid storing tokens in public records/logs. Account deletion removes device registrations. Permission denial must not affect browsing or submissions. New native build and EAS FCM v1 credentials required; no automatic Play release, rules enforcement/billing or production backend activation before validation.
