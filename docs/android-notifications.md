# Android review notifications

Optional Expo push notifications notify providers about saved approval, rejection, private edit requests, and photo decisions. Notification text contains no service name, phone number, or admin comment. Taps open My Services after authentication. Android requests permission automatically after provider sign-in, once per installation when permission is not granted and Android can ask again (including an askable denied state after upgrading). The compact notification card lives inside the My Services list and disappears after registration succeeds. Its Enable action explicitly requests permission in the app and can retry an earlier refusal while Android allows it. Settings is offered only when canAskAgain is false. Foreground checks detect permission changes without registering an unchanged device with the server again; token rotation and a new authentication session still register normally. Web and iOS are unchanged.

## Release setup

1. Configure Android FCM v1 credentials for this EAS project using `npx eas-cli@latest credentials --platform android`. Upload the Firebase project's FCM service-account credential to EAS, never to the repository. The downloaded client `google-services.json` is not this server credential.
2. If Expo push security is enabled, configure the Worker's `EXPO_ACCESS_TOKEN` secret with the corresponding Expo access token. Never expose it through EXPO_PUBLIC variables.
3. Deploy the updated photo Worker with `PUSH_ENABLED` unset/false first. Registration routes work, delivery stays off. Existing Firestore default-deny rules keep pushDevices and pushDeliveries inaccessible to all clients; no rules relaxation is required.
4. Build a new Android binary with the notifications plugin. This native module cannot be delivered only by OTA. Test with a physical Android device and the correct Google/Firebase project.
5. Set Worker `PUSH_ENABLED` to `true` to enable delivery. Test approval, rejection, edit request, photo decisions, default sound, foreground/background/cold-start taps, denied permission, and sign-out/account switching before production rollout. Sound uses the service-reviews-sound-v1 channel; registration advertises this channel to the Worker while older clients retain their original channel. Android silent mode, channel settings and Do Not Disturb remain authoritative.

No deployment, FCM credential upload, build, or production activation is performed by the implementation itself.

## Permission-flow fix — December 16, 2026

Published production Android version-11 OTA group `3866480b-a327-4217-a7cd-c53b8e1c31b2`, update `01a27de9-704b-7d79-9231-5e7532ef0a9f`, runtime `a4389664c2037c736db4c7baea090da6f55716ab`. Fixes the skipped prompt for denied-but-askable permissions and the retry button previously using passive registration. Notification registration/listeners remain global through a context provider; the optional permission card renders inside the My Services list and disappears after successful registration. Settings is only used when Android reports `canAskAgain=false`. All 16 targeted permission/UI/device/My Services tests, lint/typecheck, fingerprint comparison and Android export passed. Physical-device permission display after upgrade must still be checked on receipt of the OTA.

## Delivery and database usage

Decisions save a pending flag on the existing private request. Admin actions kick the authenticated dispatch endpoint; hourly maintenance retries. Each dispatch sends at most three notifications and checks up to three receipts. Remaining decisions stay queued, so large bursts can take multiple hourly runs. There is no client polling or notification inbox. Device registration writes only when its owner changes, and sign-out removes its binding before Firebase sign-out. Offline detachment must be retried before sign-out can finish.

Leased per-event/device delivery records avoid normal duplicate dispatches; delivery is not exactly once if a network failure happens after Expo accepts a send. Five failed attempts stop retries. Invalid device tokens are removed. Delivery metadata persists until account deletion; no automatic TTL is configured. Account deletion includes token/delivery records in its paged cleanup. A user with no registered device receives existing in-app notices only. Decisions made before this feature have no pending flag and are not backfilled.

Notifications add device/delivery reads and writes, plus the existing hourly worker's bounded pending queries. Expo push delivery itself does not require a new Firestore listener. Free-plan availability still depends on total project usage and Worker limits; monitor both after activation. Turning PUSH_ENABLED off stops dispatch reads and sends while preserving queued decisions.
