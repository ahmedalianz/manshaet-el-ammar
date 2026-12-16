// Version-pinned native compatibility patches for the next Android release.
// No APK/AAB is built here. Keep old Android behavior; never hide calls via reflection.
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const {
  withDangerousMod,
  withProjectBuildGradle,
} = require('expo/config-plugins');
const patches = [
  {
    packageName: 'react-native',
    version: '0.88.1',
    file: 'react-native/ReactAndroid/src/main/java/com/facebook/react/views/view/WindowUtil.kt',
    originalHash:
      '7a9d98619c9acd56de5fa6d828562c266229a6c6c9504b35c9ab25a3833a807d',
    patchedHash:
      '53739c1b9083dfa9b1f1c88e1e548fd04170df95d5c5efa86e2c6857be61fde9',
    replacements: [
      [
        '@Suppress("DEPRECATION")\nprivate fun Window.statusBarHide()',
        '// Android 15+ enforces transparent system bars for target 35+. Keep legacy\n// color APIs solely for devices/targets where those APIs still apply.\nprivate fun Window.usesEnforcedEdgeToEdge(): Boolean =\n    Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM &&\n        context.applicationInfo.targetSdkVersion >= Build.VERSION_CODES.VANILLA_ICE_CREAM\n\n@Suppress("DEPRECATION")\nprivate fun Window.statusBarHide()',
      ],
      [
        'private fun Window.statusBarHide() {\n  if (!decorView.isAttachedToWindow) return\n  if (isEdgeToEdgeFeatureFlagOn) {',
        'private fun Window.statusBarHide() {\n  if (!decorView.isAttachedToWindow) return\n  if (isEdgeToEdgeFeatureFlagOn || usesEnforcedEdgeToEdge()) {',
      ],
      [
        'private fun Window.statusBarShow() {\n  if (!decorView.isAttachedToWindow) return\n  if (isEdgeToEdgeFeatureFlagOn) {',
        'private fun Window.statusBarShow() {\n  if (!decorView.isAttachedToWindow) return\n  if (isEdgeToEdgeFeatureFlagOn || usesEnforcedEdgeToEdge()) {',
      ],
      [
        '  statusBarColor = Color.TRANSPARENT',
        '  if (!usesEnforcedEdgeToEdge()) statusBarColor = Color.TRANSPARENT',
      ],
      [
        '    navigationBarColor = Color.TRANSPARENT',
        '    if (!usesEnforcedEdgeToEdge()) navigationBarColor = Color.TRANSPARENT',
      ],
    ],
  },
  {
    packageName: 'expo-image-picker',
    version: '58.0.10',
    file: 'expo-image-picker/android/src/main/java/expo/modules/imagepicker/ExpoCropImageActivity.kt',
    originalHash:
      'f2ca2a26d187bb745fe2db19d0eba897a7f51fa886515a99e8538d90111f452d',
    patchedHash:
      '1d9c606bfc99d47200fca00896f78639fd62b98eb82b9c2240015949dc5e104e',
    replacements: [
      [
        'import android.view.ViewGroup\n',
        'import android.view.ViewGroup\nimport android.view.WindowManager\n',
      ],
      [
        '      WindowCompat.enableEdgeToEdge(this)',
        "      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM &&\n        context.applicationInfo.targetSdkVersion >= Build.VERSION_CODES.VANILLA_ICE_CREAM\n      ) {\n        // Edge-to-edge is enforced by the platform. Avoid the AndroidX helper's\n        // legacy system-bar color setters and keep cutouts in ALWAYS mode.\n        attributes = attributes.apply {\n          layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS\n        }\n        isStatusBarContrastEnforced = false\n        isNavigationBarContrastEnforced = false\n      } else {\n        WindowCompat.enableEdgeToEdge(this)\n      }",
      ],
    ],
  },
];
const hash = (source) => createHash('sha256').update(source).digest('hex');
function applyNativePatches(root, checkOnly = false) {
  // Validate everything before writing anything, including after dependency upgrades.
  const planned = patches
    .map((patch) => {
      const version = JSON.parse(
        readFileSync(
          join(root, 'node_modules', patch.packageName, 'package.json'),
          'utf8',
        ),
      ).version;
      if (version !== patch.version)
        throw new Error(
          `${patch.packageName} version changed (${version}); review its edge-to-edge patch.`,
        );
      const file = join(root, 'node_modules', patch.file);
      let source = readFileSync(file, 'utf8');
      if (hash(source) === patch.patchedHash) return null;
      if (hash(source) !== patch.originalHash)
        throw new Error(
          `${patch.packageName} native source changed; review its edge-to-edge patch.`,
        );
      if (checkOnly)
        throw new Error(
          `${patch.packageName} native edge-to-edge fix is not prepared. Run npm run prepare:native-edge-to-edge.`,
        );
      for (const [before, after] of patch.replacements) {
        if (source.split(before).length !== 2)
          throw new Error(`Unexpected patch context: ${patch.packageName}`);
        source = source.replace(before, after);
      }
      if (hash(source) !== patch.patchedHash)
        throw new Error(`Unexpected patch result: ${patch.packageName}`);
      return { file, source, packageName: patch.packageName };
    })
    .filter(Boolean);
  for (const { file, source } of planned) writeFileSync(file, source);
  return planned.map(({ packageName }) => packageName);
}
const materialBlock = `// @generated ammar-edge-to-edge-material begin
// Stable upstream Android 15 system-bar guards; scoped to Material only.
subprojects {
    configurations.configureEach {
        resolutionStrategy.eachDependency { details ->
            if (details.requested.group == 'com.google.android.material' && details.requested.name == 'material') {
                details.useVersion('1.14.0')
                details.because('Android 15 edge-to-edge compatibility fixes')
            }
        }
    }
}
// @generated ammar-edge-to-edge-material end`;
function configureMaterial(source) {
  const cleaned = source
    .replace(
      /\n?\/\/ @generated ammar-edge-to-edge-material begin[\s\S]*?\/\/ @generated ammar-edge-to-edge-material end\n?/g,
      '',
    )
    .trimEnd();
  return `${cleaned}\n\n${materialBlock}\n`;
}
function withAndroidEdgeToEdge(config) {
  const buildProperties = config.plugins?.find(
    (entry) => Array.isArray(entry) && entry[0] === 'expo-build-properties',
  );
  if (buildProperties?.[1]?.android?.buildReactNativeFromSource !== true) {
    throw new Error(
      'The React Native edge-to-edge patch requires expo-build-properties android.buildReactNativeFromSource=true.',
    );
  }
  config = withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy')
      throw new Error(
        'Review edge-to-edge Gradle configuration for a non-Groovy project.',
      );
    mod.modResults.contents = configureMaterial(mod.modResults.contents);
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      applyNativePatches(mod.modRequest.projectRoot);
      return mod;
    },
  ]);
}
module.exports = Object.assign(withAndroidEdgeToEdge, {
  patches,
  applyNativePatches,
  configureMaterial,
});
