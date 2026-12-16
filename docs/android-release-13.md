# Android release 13 preparation

Status: prepared locally; no build, submission, OTA or worker deployment performed for this preparation.

- `android.versionCode` is 13; EAS production uses the local version source.
- Edge-to-edge source patches and Material 1.14.0 configuration are enabled. React Native compiles from source. Native compilation/device verification remains required; source checks do not guarantee an AAB will compile or Play warnings will disappear.
- Prepared Android fingerprint: `fe74761aa2eeb8aea04722a6f5c50d79a894851c`. Recompute before release if native inputs change. Do not override this to the version-8 or shared 11/12 runtime.
- All update decisions prefer `ExpoApplication.nativeBuildVersion`. Never infer an installed version from an OTA config or runtime: versions 11 and 12 share a runtime.
- Known installed native versions below 12 use the mandatory update-only root. Version 12+ opens the normal app when the release policy does not announce a higher version. The shared 11/12 runtime alone is not a fallback when native metadata is unavailable.
- A single `StoreUpdateBanner` checks the Worker release policy for installed native versions, including 12 and 13. It has one Google Play action; no Later button, snooze, or automatic restart. The obsolete flexible-update entry delegates to this controller and is not mounted separately.
- Routine OTA updates download silently and apply at the next cold launch.
- Worker configuration and live target remain 12. Do not activate target 13 before the store release is available to affected users.

## Release sequence after a native build is authorized

1. Build and test the release artifact: launch, sign-in, photo selection/cropping/upload, keyboard, modal placement, light/dark system bars, display cutouts, gesture and three-button navigation on Android 14 and Android 15+.
2. Check the Play-generated download size and rescan the new artifact for edge-to-edge warnings. React Native source compilation increases build time; measure actual artifact size/performance rather than assuming an improvement or regression.
3. Publish native release 13 to Google Play. Confirm Update is offered on an eligible device/account before activating enforcement.
4. For existing version-12 users, prepare and verify a **separate compatible OTA** of the native-version-aware, policy-driven controller against the shared 11/12 baseline. The already-live correction only gates native versions below 12; changing the Worker target alone will not teach that older controller to enforce 13. Do not publish the entire edge-to-edge working tree to the old runtime.
5. Only after store availability is confirmed, change `ANDROID_LATEST_VERSION_CODE` to 13 in both the deployed Worker policy and its repository config. Until then retain 12.
6. Test 8/10/11/12 → 13 upgrades without clearing app data; native 13 must never be blocked by a cached old update screen. Check versions 11 and 12 independently even though they share a runtime.

## Preparation checks completed

- Lint and TypeScript checks passed.
- Full Jest suite: 101 suites, 818 tests passed. Final run used `--forceExit` because the existing test harness retains open asynchronous handles; earlier completed runs were stopped without touching app data.
- Five native patch tests and installed-source verification passed.
- Isolated Android `expo prebuild --no-install` succeeded in `/var/folders/ks/v4y61jj55sqfs58q70k6y_800000gn/T/ammar-v13-prebuild-5knmg5c0`. Generated Gradle confirms versionCode 13, RN/Hermes source substitutions and Material 1.14.0 resolution.
- This was configuration generation only: no Gradle compilation, EAS build, store submission, OTA publication or Worker deployment.
