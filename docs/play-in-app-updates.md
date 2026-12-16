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
