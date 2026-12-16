/* global __dirname */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} = require('node:fs');
const { join, dirname } = require('node:path');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const {
  applyNativePatches,
  patches,
  configureMaterial,
} = require('../plugins/withAndroidEdgeToEdge');
const withAndroidEdgeToEdge = require('../plugins/withAndroidEdgeToEdge');
const hash = (text) => createHash('sha256').update(text).digest('hex');
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'edge-native-test-'));
  for (const patch of patches) {
    let source = readFileSync(
      join(__dirname, '..', 'node_modules', patch.file),
      'utf8',
    );
    if (hash(source) === patch.patchedHash) {
      for (const [before, after] of [...patch.replacements].reverse())
        source = source.replace(after, before);
    }
    assert.equal(
      hash(source),
      patch.originalHash,
      'fixture must match the pinned upstream source',
    );
    const file = join(root, 'node_modules', patch.file);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
    const packageFile = join(
      root,
      'node_modules',
      patch.packageName,
      'package.json',
    );
    writeFileSync(packageFile, JSON.stringify({ version: patch.version }));
  }
  return root;
}
test('patches both pinned dependencies, preserves legacy behavior and is idempotent', () => {
  const root = fixture();
  try {
    assert.throws(() => applyNativePatches(root, true), /not prepared/);
    assert.equal(applyNativePatches(root).length, 2);
    assert.deepEqual(applyNativePatches(root), []);
    assert.deepEqual(applyNativePatches(root, true), []);
    for (const patch of patches)
      assert.equal(
        hash(readFileSync(join(root, 'node_modules', patch.file))),
        patch.patchedHash,
      );
    const react = readFileSync(
      join(root, 'node_modules', patches[0].file),
      'utf8',
    );
    assert.match(react, /usesEnforcedEdgeToEdge/);
    assert.match(
      react,
      /if \(!usesEnforcedEdgeToEdge\(\)\) statusBarColor = Color.TRANSPARENT/,
    );
    assert.match(
      react,
      /if \(!usesEnforcedEdgeToEdge\(\)\) navigationBarColor = Color.TRANSPARENT/,
    );
    assert.match(react, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/); // Older Android remains supported.
    const crop = readFileSync(
      join(root, 'node_modules', patches[1].file),
      'utf8',
    );
    assert.match(
      crop,
      /targetSdkVersion >= Build.VERSION_CODES.VANILLA_ICE_CREAM/,
    );
    assert.match(crop, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS/);
    assert.match(
      crop,
      /else \{\n        WindowCompat.enableEdgeToEdge\(this\)/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('refuses unknown native source before changing either package', () => {
  const root = fixture();
  try {
    const first = join(root, 'node_modules', patches[0].file);
    const original = readFileSync(first, 'utf8');
    const second = join(root, 'node_modules', patches[1].file);
    writeFileSync(
      second,
      readFileSync(second, 'utf8') + '\n// changed upstream\n',
    );
    assert.throws(() => applyNativePatches(root), /source changed/);
    assert.equal(readFileSync(first, 'utf8'), original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('refuses a dependency upgrade until its patch is reviewed', () => {
  const root = fixture();
  try {
    writeFileSync(
      join(root, 'node_modules', 'react-native', 'package.json'),
      JSON.stringify({ version: '0.88.2' }),
    );
    assert.throws(() => applyNativePatches(root), /version changed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('pins the stable Material fix only and does not duplicate generated Gradle code', () => {
  const gradle = configureMaterial('buildscript { }\n');
  assert.equal(configureMaterial(gradle), gradle);
  assert.match(gradle, /requested.group == 'com.google.android.material'/);
  assert.match(gradle, /requested.name == 'material'/);
  assert.match(gradle, /useVersion\('1.14.0'\)/);
});
test('refuses config that would silently use an unpatched precompiled React Native', () => {
  assert.throws(
    () => withAndroidEdgeToEdge({ plugins: [] }),
    /buildReactNativeFromSource=true/,
  );
});
