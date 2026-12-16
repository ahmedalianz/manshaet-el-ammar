# Android edge-to-edge warning in version 11

Investigated December 16, 2026. The initial investigation did not change dependencies. Native preparation was subsequently authorized and is described below. No native compilation, APK/AAB, EAS build, or OTA was started or published for this preparation.

Play Console reports `Window.setStatusBarColor`, `Window.setNavigationBarColor`, `LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT`, and `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`. The published version-11 build is `b1f15fc8-53f5-467a-b3c6-3bd6c883752d`.

## Verified origins

Read `BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map` from that existing AAB to resolve the obfuscated entries. The mapping was inspected locally; do not commit the release binary or mapping.

| Reported location | Verified origin |
| --- | --- |
| `com.facebook.react.views.view.WindowUtilKt.enableEdgeToEdge` | React Native 0.88.1 window helpers set transparent system-bar colors and configure legacy display cutouts. |
| `expo.modules.imagepicker.ExpoCropImageActivity.onCreate` | Expo Image Picker 58.0.10 calls `WindowCompat.enableEdgeToEdge` through its window customization method. AndroidX Core 1.17.0 contains the deprecated color calls and older cutout handling. |
| `fn2.N` | `com.google.android.material.datepicker.MaterialDatePicker.onStart`, with inlined Material `EdgeToEdgeUtils.applyEdgeToEdge`. |
| `te1.i` | `com.swmansion.rnscreens.gamma.modals.formsheet.FormSheetDialog`, with inlined Material `BottomSheetDialog.onCreate`. |
| `i83.m`, `i83.r` | R8-generated API outline methods accepting `WindowManager.LayoutParams`; these are generated cutout helpers, not app-authored classes. |

## Why no speculative patch was applied

The installed Expo SDK 58 supports React Native 0.88.1. The React Native 0.88.2 maintenance source still contains the same system-bar color calls and deprecated cutout constants. Cached AndroidX Core 1.18.0 bytecode also retains the calls present in 1.17.0. Merely upgrading either does not demonstrate that this warning disappears.

Changing JavaScript, removing a modal's translucency prop, disabling photo cropping in JavaScript, or publishing an OTA cannot remove these compiled methods from the already published version-11 binary. Some methods provide older Android compatibility; deleting them blindly can change system-bar appearance, contrast, and cutout layouts. Suppression annotations or reflection are not a migration.

The published version-11 warning is not resolved by source preparation. A native compilation/build and a new Play analysis are required to validate the prepared changes; none was started because the owner explicitly requested no new build.

## Native preparation for the next production release

`plugins/withAndroidEdgeToEdge.js` contains the reviewed, version-pinned changes. It is registered in `app.json` and runs during Android prebuild. The package postinstall hook applies the same source preparation after installation. No generated `android/` or `ios/` project was edited by hand.

- **React Native 0.88.1:** When both device and target are API 35+, avoid the direct status/navigation-bar color setters and use the inset-controller hide/show path instead of legacy DEFAULT/SHORT_EDGES cutout handling. Existing older-device/older-target code remains intact.
- **Expo Image Picker 58.0.10:** On API 35+ with target 35+, rely on the enforced transparent bars, use ALWAYS cutout mode, and retain the existing inset-sized status-bar background and icon contrast handling. The legacy AndroidX helper is used only on older device/target combinations.
- **Material Components 1.14.0:** Resolve this stable upstream release for all Material requests, including those from Screens and the date picker. Its system-bar helpers guard the old setters on Android 15+, and BottomSheetDialog delegates to the guarded helper. The override is scoped to `com.google.android.material:material` only.

### Important implementation tradeoff

`expo-build-properties.android.buildReactNativeFromSource` is enabled. React Native normally comes from a precompiled Maven binary; patching its installed Kotlin source would otherwise have no effect. This setting also changes Hermes dependency resolution and **significantly increases native build time**. It does not compile anything until a build is separately authorized. iOS source compilation was not enabled. The current version code was left unchanged.

Patch application verifies the dependency versions and original/patched SHA-256 hashes. It validates both files before writing either, is idempotent, and fails rather than applying an unreviewed patch after an upstream dependency change. When upgrading Expo/React Native/Image Picker, review and update or retire these patches before accepting the new package versions.

Commands that do not build an APK/AAB:

```sh
npm run prepare:native-edge-to-edge
npm run check:native-edge-to-edge
npm run test:native-edge-to-edge
```

### Validation completed without a build

Five Node tests cover real pinned-source patching, retained legacy paths, repeated application, atomic rejection of unknown source/version changes, idempotent Material configuration, and rejecting configuration that would use precompiled unpatched React Native. Lint and typecheck passed. `expo prebuild --platform android --no-install` succeeded **only in an isolated temporary checkout**; its generated settings.gradle contains React Native/Hermes source substitutions and its project build.gradle contains the Material 1.14.0 override. No Gradle compile or assemble/bundle task was invoked.

### Verification still required when a native build is authorized

1. Resolve/compile the full native dependency graph and inspect the resulting release artifact; source preparation is not a compilation guarantee.
2. Test light/dark system bars, icon contrast, display cutouts, keyboard and modals, including photo picker/cropping and both gesture and three-button navigation. Include Android 14 and Android 15+ devices.
3. Recheck the Play report for the newly built version and deobfuscate any remaining entries with that version's mapping. These fixes prevent the reported legacy paths on enforced edge-to-edge devices; backward-compatible calls still exist for older Android. Play's static scanner can continue reporting retained compatibility code, so **do not promise a warning-free release before rescanning the new AAB**.

These are native changes and must not be published over the old version-8/version-11 OTA runtimes. Their next runtime must come from the new native fingerprint.

References:

- [Android 15 edge-to-edge changes](https://developer.android.com/about/versions/15/behavior-changes-15#edge-to-edge)
- [React Native 0.88.2 WindowUtil source](https://github.com/facebook/react-native/blob/v0.88.2/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/views/view/WindowUtil.kt)
- [Expo SDK 58 native build configuration](https://docs.expo.dev/versions/v58.0.0/sdk/build-properties/)
- [Material 1.14.0 guarded edge-to-edge utilities](https://github.com/material-components/material-components-android/blob/1.14.0/lib/java/com/google/android/material/internal/EdgeToEdgeUtils.java)
- [Material 1.14.0 bottom-sheet implementation](https://github.com/material-components/material-components-android/blob/1.14.0/lib/java/com/google/android/material/bottomsheet/BottomSheetDialog.java)
