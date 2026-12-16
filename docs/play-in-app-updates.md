# Google Play flexible updates and the version-8 OTA banner

Users are on version code 8. Version 9 was not released; version 10 is already on Play. The next native build is version 11.

## Native version 11

`modules/play-app-updates` wraps Google's `app-update:2.1.0` using the Expo Modules API. Autolinking includes it in the next Android build. It checks eligible Play releases at startup/resume, prompts at most daily per version, launches FLEXIBLE only, and polls every 15 seconds only while downloading and foregrounded. Downloaded updates offer explicit restart/install; cancellation, offline checks, and unsupported/sideloaded installations leave the app usable. Web/iOS are no-ops. No restart is automatic, so residents can save forms first.

The module compiled successfully in an isolated generated Android project. Actual eligibility and Google confirmation/download/install behavior must be tested using a Play-installed build and a higher eligible test release; it cannot be verified through Expo Go or a normal sideload.

## Version-8 banner

`StoreUpdateBanner` reads the installed native version from ExpoApplication when available, not the OTA manifest. The version-8 build does **not** include ExpoApplication (confirmed in its native fingerprint and isolated autolinking output). For that binary, the banner recognizes the verified version-8 runtime via `expo-updates.runtimeVersion`. Unknown runtimes without ExpoApplication remain hidden. It checks the public Worker policy at most once per five minutes per foreground session. The current version-8 prompt is a centered, non-dismissible modal with a single update button; outside taps and Android Back do not close it, and earlier Later snoozes are ignored. The fixed button URL opens this app's Play listing. Android 11+ binaries use the native flow instead.

`GET /v1/app-release` returns `{versionCode}` from `ANDROID_LATEST_VERSION_CODE`. The default is **0 (inactive)**; values below 11 also remain inactive. Do not activate 11 until its production Play rollout is available to the intended users. Setting the variable to 0 disables the banner. No Firebase reads or login are needed. Responses are cached for five minutes.

## Safe release sequence

1. Deploy the updated Worker while the policy is inactive.
2. Run `node scripts/prepare-legacy-update-banner.mjs`. It creates a temporary checkout from the reviewed version-8-compatible commit `060a555`, overlays only the banner and policy helper, and runs the existing Play compatibility check. Native package hashes/configuration are verified; dependency source paths from the shared node_modules symlink are normalized. It retains the baseline's native-directory marker. No notification/native-module changes or ranking changes are copied into that OTA.
3. From the printed checkout: `EAS_NO_VCS=1 CI=1 npm run update:play:android -- --message "Google Play update reminder"`. This targets production Android runtime `34438c59a91643d6161040ca49acef7e05a0a823`. Keep the policy inactive until step 5. This does not publish or replace the native module.
4. Build version 11 with EAS production; test, submit and release on Google Play. Do not send a version-10 prompt.
5. Once version 12 is available, set the Worker's `ANDROID_LATEST_VERSION_CODE` to `12`. Existing version-8 users with the banner OTA will then see the reminder on next foreground check. All new native binary versions require actual Play publication before announcing them.

The version-8 baseline and the native version-11 build have different runtimes. Never bypass the native compatibility guard to publish the working tree to the version-8 runtime. Version-10 users cannot acquire Google's native module by OTA either; their native flow starts after installing version 11.

## Release preparation completed

Worker policy deployed inactive (`versionCode: 0`). Banner-only version-8 OTA group: `d892817e-cf81-4afd-abce-27acae9c543f`, runtime `34438c59a91643d6161040ca49acef7e05a0a823`. Native version-11 production build: `b1f15fc8-53f5-467a-b3c6-3bd6c883752d`. Activate policy 11 only after this release is actually available on Play. No version-10 reminder was activated.

## Production activation — December 16, 2026

After the owner confirmed the new production build was published, republished the banner-only version-8 OTA to production Android: group `a9863f01-7a55-4773-9f29-4b17fbf559ef`, update `01a27dcd-5db2-78b8-a3dd-9d48efe642bc`, runtime `34438c59a91643d6161040ca49acef7e05a0a823`. Isolated checkout: `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v8-banner-YIuSsZ`. This contains the reviewed baseline plus the banner, not the current native module/notification changes or later UI changes. A type-only adjustment stores the existing press/hover callback state in a local variable to avoid an excess-property type error; runtime behavior is unchanged. Native compatibility, isolated lint/typecheck, Android export, and five banner/policy tests passed.

Activated `ANDROID_LATEST_VERSION_CODE=12` in Wrangler configuration and deployed Worker version `f7815b08-a088-4648-8bcf-80916e95e128`. Live `GET /v1/app-release` verified `{"versionCode":12}`. Reminders may wait for the OTA to download and a subsequent launch; foreground policy checks are throttled to five minutes and Later snoozes for one day.

The initial banner silently returned when ExpoApplication was absent. Reproduced this in a regression test and corrected it using the known native runtime fallback described above. Published corrected version-8 production OTA group `d5c0b900-2d60-4f13-9db4-db7a1e890f3b` (Android update `01a27dd7-c211-75b8-990a-2b81455911e2`). All seven banner/policy tests, root and isolated lint/typechecks, native compatibility check and Android export passed. Device-side receipt/display still requires the updated OTA to download and run; no new store binary is required for this fix.

Replaced the bottom banner with a centered mandatory update modal at the owner's request. Production version-8 OTA group `f6458d9f-0f3f-4cf4-940c-e008fb472dd7`, Android update `01a27de1-e81a-76bb-b68e-63d8710aede0`, same version-8 runtime. One Play Store button, no Later/close button, non-interactive backdrop, no-op Android Back handler. Previous dismissal timestamps are ignored. Store-opening errors stay inside the modal and allow retry. Content scrolls within the centered card for small screens/large fonts. Eight reminder tests, lint/typechecks, native compatibility and Android export passed.

### Local legacy prompt hardening (not published)

Read-only production checks on December 16 confirmed policy version 12 and the version-8 modal update `01a27de1-e81a-76bb-b68e-63d8710aede0` still served to runtime `34438c59a91643d6161040ca49acef7e05a0a823`. Its cached export hash matches the served launch asset key; it has the correct Worker URL and no notification permission feature. The affected physical device was not connected, so its running update and notification prompt remain unverified.

The prepared fix initializes the known legacy runtime's mandatory modal immediately using already-published native version 11 as a minimum; the server can raise that target (currently 12). This fallback intentionally stays visible when policy requests fail or return zero. Other runtimes retain native version/policy detection. Stories are suppressed on this runtime, OTA downloads remain silent until next launch, and Android notification registration/settings are explicitly suppressed. The legacy preparation script retains baseline story assets while overlaying these startup guards. No build or OTA was published.

### Version-8-only prompt fix published

Published only the isolated legacy prompt fixes on December 16, 2026 after explicit approval: production Android group `e9ed6f2c-d843-4d23-b30a-7b71e6e7f0cb`, update `01a27fa0-5aab-7dc3-a474-97c0374c7b5a`, runtime `34438c59a91643d6161040ca49acef7e05a0a823`. Checkout: `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v8-banner-BZHftJ`. Baseline-diff allowlist, native compatibility, isolated lint/typecheck, and Android export passed; startup tests passed 24/24 before release. The temporary checkout used `EAS_NO_VCS=1`; no build was started. Other working-tree changes were excluded. The legacy baseline contains no Android notification feature. Production manifest verification confirms version 8 serves this update while version 11 remains on `01a27de9-704b-7d79-9231-5e7532ef0a9f`.

### Silent routine OTA updates (local, not published)

`AppUpdatesWatcher` now downloads routine OTA updates silently for the next cold launch on every supported runtime. It never opens the OTA feedback announcement or calls `reloadAsync`. Once an update downloads successfully, further foreground checks stop for that mounted session; failures and no-update results retain the five-minute retry cooldown. Google Play prompts and story history/catalog remain separate and unchanged. No build or OTA was published for this change.

### Silent OTA watcher published to version 8 only

After explicit approval, published production Android group `4fa874d8-cd34-4f75-8770-3e383bde209b`, update `01a27fa9-28ac-7f99-8f4c-9aa3ba717311`, runtime `34438c59a91643d6161040ca49acef7e05a0a823`, on December 16, 2026. Isolated checkout `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v8-banner-Cd4MbS` differs from the preceding isolated release only in `AppUpdatesWatcher.tsx`. Mandatory Play prompt and legacy startup guards remain intact. Native compatibility, isolated lint/typecheck, and Android export passed. Production manifest confirmed the new version-8 update and unchanged version-11 update `01a27de9-704b-7d79-9231-5e7532ef0a9f`. No build or other working-tree changes published. Existing older code may still display its old restart announcement until this OTA has downloaded and is activated on the next cold launch.

### Device follow-up: multiple version-8 runtimes

Read-only EAS inventory and manifest checks found three different native builds labelled version 8. Production build `b4537717-3efe-4cea-83dd-39aa025752d1` uses runtime `34438c59a91643d6161040ca49acef7e05a0a823` and receives the latest fix `01a27fa9-28ac-7f99-8f4c-9aa3ba717311` (served asset key matches the isolated export hash). Earlier production build `7f3aea16-de5d-417e-9058-eb555750e92c` uses `e78ef3786da48ace5bec946d12ca3fde1f22c97a` and still receives `01a25151-64f8-7851-ae4f-6af67ede5b0d`. Internal notification-test APK `89c9bda8-e9a9-4949-af1d-6eb7d7997cdc` uses runtime `ddaba5ae11630981bfb20a6ad08cfc57a4bdeb5d` on channel `notifications-test`, which returns no OTA manifest. No physical device was connected to verify which is installed. Version code alone is insufficient to establish OTA eligibility. No additional publication was performed during this investigation.

### Silent OTA watcher published to version 11 only

Explicitly authorized production Android publication on December 16: group `ed511750-01c9-436d-977e-26f14c39c3d8`, update `01a27fd5-4fb6-7dd6-ba9c-0c4cb115beb0`, runtime `a4389664c2037c736db4c7baea090da6f55716ab`. Isolated checkout `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v11-silent-l_9y4twn` reconstructed published application sources from the source map whose bundle MD5 matched the live version-11 asset. Exact source comparison confirmed only AppUpdatesWatcher.tsx differs. Native fingerprints matched the saved version-11 fingerprint (normalizing dependency paths and retaining the native-directory marker). An initial auto-review rejection flagged an unrelated Motion.tsx typing adjustment; it was removed before the approved publication. Root lint/typechecks and 20 relevant tests passed; isolated lint passed, and isolated typecheck has the unchanged published Motion.tsx hovered typing error. Export and publication succeeded. Production manifest confirmed the new version-11 update and unchanged version-8 update `01a27fa9-28ac-7f99-8f4c-9aa3ba717311`. No build started; pending admin, search, edge-to-edge, and other changes excluded.

### Version-11 Play prompt dismissal fix published

Explicitly authorized December 16 production Android group `9a292aca-1085-4949-a669-ace311e186a6`, update `01a27fdd-211d-7ed6-98f7-5b9f514c51a5`, runtime `a4389664c2037c736db4c7baea090da6f55716ab`. Isolated checkout `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v11-play-prompt-uk5zst80` differs from the previous version-11 isolated checkout only in `PlayFlexibleUpdates.android.tsx`. Explicit Later action now writes a v2 snooze key; old prematurely saved snoozes no longer suppress prompts. Non-identifying diagnostics report missing module, check results, and errors. Root lint/typecheck and six relevant tests passed; isolated lint/native compatibility/export passed. Live manifests confirmed this update and unchanged version-8 OTA. No build or other pending changes published. Device Play listing offered Update, but actual Play API result remains to be checked after this OTA activates; do not claim device confirmation solely from publication.

### Mandatory update-only OTA for versions 8, 10 and 11

At the owner's request, removed the dismissible application flow for these obsolete releases and published a minimal update-only entry (mandatory-update-entry.tsx). It registers MandatoryStoreUpdateApp with a single Google Play button, no Later button, no interactive backdrop, no-op Modal onRequestClose, and a silent AppUpdatesWatcher. All ordinary screens, stories, notification prompts and pending admin/search/native changes are absent from this entry's dependency graph. The cached bundle is about 1.3 MB with no new image assets; no native build was started. Google Play remains an external OS application: users can leave it, but reopening the old binary shows the same mandatory gate. This targets only old runtimes; installing the current native release restores the normal application.

The owner subsequently requested skipping version 7. The version-7-only runtime 91b6712466accfb2839443d27ceb8a23249a7ffb was not published and was verified unchanged. Runtime e78ef3786da48ace5bec946d12ca3fde1f22c97a is shared by an older version-8 and version-7 build; publication for version 8 also reaches that version-7 build. This limitation was explained before publishing.

Four isolated native compatibility checks passed against stored build fingerprints. Original native inputs were restored by their recorded SHA-1 hashes, dependency/autolinking snapshots matched (version 10 includes ExpoApplication and notifications), and runtime overrides were verified. Root lint/typecheck and 28 regression tests passed. No version-12 runtime or worker configuration was published.

Release records:

- a4389664c2037c736db4c7baea090da6f55716ab: update `01a27fe8-54a0-782c-aabb-bedc9966685d`, group `75daa54d-f5bf-4ddf-a8ba-8889273d2b4e`
- 6f70535b6b799022bf9fefcf63188dae3f9750f4: update `01a27fe8-d8d8-7407-9314-0fea1d4be99a`, group `175c293e-b4f7-4b74-a9ba-59cdae3ea458`
- 34438c59a91643d6161040ca49acef7e05a0a823: update `01a27fe9-2508-73bb-94a7-a59a77378af2`, group `d1b57660-203e-4890-bbeb-c42ca0e9d521`
- e78ef3786da48ace5bec946d12ca3fde1f22c97a: update `01a27fe9-7150-7c4d-9e16-35853a9c8a02`, group `4a393b1a-86dc-452b-92c4-88023ceb5a2d`
- 91b6712466accfb2839443d27ceb8a23249a7ffb: update `01a24cea-2874-7ab2-9d31-018d068622df`, group `b837de23-a33d-4290-ab1d-56b0fbc60373` (version-7-only: unchanged)

Connected Google Play phone version 11 successfully activated the mandatory entry after a cold launch. UI hierarchy showed only the title, required-update text, and one clickable action «حدّث الآن». On returning to the app the gate persisted. Hardware Back returned to Google Play rather than exposing an application screen; therefore do not claim it prevents leaving the app. Google Play subsequently showed an update in progress; no automated click confirmed downloading or installation during this check.

### Corrected shared version-11/12 runtime gate

Device inspection confirmed native version 12 installed from Google Play. Both production version-12 builds (`5c805656-ac16-4934-9cca-0e75edb648a7`, `0759534c-b72a-48fb-acff-994bd04c79a9`) share runtime `a4389664c2037c736db4c7baea090da6f55716ab` with version 11. Therefore the earlier claim that version 12 was untouched was incorrect: runtime-targeted updates also reach version 12. Do not infer native version from a fingerprint or OTA manifest.

After explicit approval, published correction group `befa04c7-1a6c-48fa-9703-75e39231f86c`, update `01a27fed-b9b1-7dee-831f-3ccccebe5800` to that shared production runtime. Restored the previous full published application baseline with NativeReleaseGate in `src/app/_layout.tsx`: read ExpoApplication.nativeBuildVersion; values below 12 render MandatoryStoreUpdateApp, values 12+ render the original RootLayout. AppUpdatesWatcher remains silent. No build or pending admin/search/native changes included. Isolated checkout `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v11-play-prompt-uk5zst80`.

Native compatibility, lint, export and live manifest verification passed. Executing the actual transpiled NativeReleaseGate verified native 11 selects the mandatory component and native 12/13 select the normal root. Typecheck retains only the unchanged baseline Motion.tsx hovered typing error; that file was deliberately not changed. Initial publication attempt was blocked by approval review because the correction affects version 12; the owner explicitly approved the shared-runtime correction before it was published.

Connected-device verification after the correction: native versionCode=12, normal home screen with search/categories/service cards and tabs visible, no «حدّث الآن» gate. The OTA downloaded silently and activated after a second cold launch. No app data was cleared and no native build was installed by the agent.

### Repository prepared for native release 13 (not published)

Version code is 13. The previously isolated native-version protection is now in the repository root: native versions below 12 render the mandatory gate; native 12+ render the regular app. StoreUpdateBanner prefers installed native version over runtime, checks release policy for newer versions on all native releases, and offers only the Play button. Shared-runtime metadata alone cannot identify version 11 versus 12. Removed the separately mounted dismissible PlayFlexibleUpdates flow; its compatibility export delegates to the same mandatory controller. Silent OTA retained. Server target remains 12. See android-release-13.md for build/device verification and the separate compatible version-12 OTA needed after Play availability of 13 is confirmed.
