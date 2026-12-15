# Web/PWA delivery

## Current production deployment

- Website: https://manshaet-el-ammar.vercel.app
- Vercel project: `manshaet-el-ammar` in the existing account; production public Firebase variables configured. Future builds use Node 24.x.
- Firebase authorized hostname added while preserving all previous domains.
- Photo Worker permits this exact origin; other origins remain rejected and native/no-Origin requests remain supported. Worker deployment `338b3e49-14b4-4a27-891f-35631b5a235c`.
- Verified public home/live service data, SPA direct-link response, manifest, Apple icon, API health, 204 preflight, untrusted-origin 403 and unauthenticated-request 401. No real service requests were submitted or moderated during deployment.
- Deployment used the CLI workspace snapshot. No Git auto-deploy integration or Android release/OTA was created.
- Still validate sign-in, uploads and installed standalone mode on a real iPhone.


## Build and local preview

Use the existing Node/npm installation. `npm ci` in a new checkout, then `npm run build:web`; output is `dist/`. Serve with an SPA-capable static host. Vercel settings are checked in (`vercel.json`). No service worker or offline mutation queue is installed.

The site is the shared Expo application, not a separate frontend. Native Google auth, native time picker and contact import remain native. The web time field uses the same HH:mm values. Manual contact entry is available in the browser. Browser text drafts/favorite IDs/theme persist; public directory snapshots are memory-only on web. Unuploaded photos require reselection after reload; uploaded candidate identity and submission IDs remain available for safe retries. Browser storage can still be cleared/evicted by the OS.

## First Vercel deployment (no custom domain required)

1. Import this repository into a Vercel project. Use the checked-in build/output settings and lockfile. Do not configure an Android build or EAS update.
2. Set public client variables in Vercel: `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_PHOTO_API_URL`. Values must belong to the existing Firebase project. A Web App registration in that project can supply its own appId. These values are public client configuration, never server credentials. Keep secrets exclusively in the Worker.
3. After Vercel assigns the stable `YOUR-PROJECT.vercel.app` origin, add that hostname to Firebase Authentication authorized domains. Verify Google provider/OAuth configuration. No Android signing fingerprint changes are needed.
4. Add the exact `https://YOUR-PROJECT.vercel.app` origin to deployed Worker `ALLOWED_ORIGINS`, preserving any existing permitted origins. Do not use `*` or authorize arbitrary preview domains. Native requests without Origin continue using current behavior. A staging origin must be separately authorized. Commit no fake production URL.
5. Verify browser preflights and authenticated GET/POST/PUT/DELETE, private previews, photo approval and account/service deletion. The checked-in origin list stays empty until an actual origin is known.
6. Keep Google's existing popup sign-in path. Test Safari and installed mode on a real iPhone. If redirect auth is required, separately configure a same-origin `/__/auth/*` reverse proxy to the existing Firebase auth helper and a **web-only** authDomain; this namespace is excluded from the SPA fallback. Do not simply point authDomain at Vercel or replace native environment values.

No Firestore indexes/schema/security rules changes, billing changes or global App Check enforcement are required. Existing owner/admin authorization remains the security boundary. Additional users share the existing Firebase quotas.

## Installation and cache policy

Open the HTTPS site in Safari, choose Share → Add to Home Screen (and Open as Web App where offered). Installation is optional. iPhone installation guidance is shown only outside standalone mode and can be dismissed for the tab session. Target iOS Safari 17+.

Manifest identity/start_url/scope remain `/`. Install icons include 192px/512px and Apple touch icon. HTML is revalidated; fingerprinted Expo assets are immutable. API/private image cache policy remains server-controlled `no-store`. No service worker intercepts requests and no Firebase disk persistence is added.

## Release checklist

- Guest: home/search/categories/pages/details/photo modal/favorites/direct-link refresh/404/emergency/info pages; never place real emergency calls.
- Auth: email/Google cancellation/popup blocked/reopen/session clearing/cross-tab switch/reset/reauthentication/deletion. Use a disposable test account.
- Provider: all modes/mobile+landline/consent/hours/overlaps/overnight; submit/edit/resubmit/comments/claims; slow double taps/background/reload after uncertain success.
- Photos: portrait/landscape/large/HEIC/invalid/cancel, compression cap/upload/progress/retry; reload both before and after upload; missing/expired candidate; private preview stays private.
- Admin: both approval orders/rejection/hide/restore/delete/ownership transfer/reports/support, including unauthorized direct requests.
- Safari tab and installed app: keyboard/safe areas/portrait+landscape/VoiceOver/reduced motion/text enlargement/light+dark; storage unavailable/offline/reconnect. Avoid automatic refresh loops.
- Android: full tests, lint/typecheck and Android JS export; installed Play-release smoke test for auth, native contacts/time picker/photos/forms/moderation before any Android release.

Production readiness requires authorized domains/CORS plus real-iPhone authenticated validation. Chromium viewport tests do not establish Safari/standalone compatibility. Web deployments do not publish EAS updates. Changes to shared Expo config can affect future fingerprint-derived native runtimes; do not ship an unrelated OTA based solely on this web branch.
