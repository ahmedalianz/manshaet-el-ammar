import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { nativeDifferences } from './update-play-android.mjs';

const baseline = JSON.parse(
  await readFile(
    new URL('./play-android-runtime.json', import.meta.url),
    'utf8',
  ),
);

test('accepts JS release metadata and web settings without changing native compatibility', () => {
  const current = structuredClone(baseline);
  current.sources.find((s) => s.filePath === '.gitignore').hash = 'changed';
  current.sources.find((s) => s.id === 'packageJson:scripts').hash = 'changed';
  const source = current.sources.find((s) => s.id === 'expoConfig');
  const config = JSON.parse(source.contents);
  config.web.output = 'single';
  source.contents = JSON.stringify(config);
  assert.deepEqual(nativeDifferences(baseline, current), []);
});

test('rejects changed, added and removed native packages and changed plugin files', () => {
  const current = structuredClone(baseline);
  current.sources.find((s) => s.name === 'expo-constants').hash =
    'different-version';
  current.sources.find(
    (s) => s.filePath === 'plugins/withOptionalPortrait.js',
  ).hash = 'changed-plugin';
  current.sources = current.sources.filter((s) => s.name !== 'expo-contacts');
  current.sources.push({
    type: 'package',
    filePath: 'node_modules/expo-notifications/package.json',
    hash: 'new',
  });
  assert.equal(nativeDifferences(baseline, current).length, 4);
});

test('rejects native permission changes', () => {
  const current = structuredClone(baseline);
  const source = current.sources.find((s) => s.id === 'expoConfig');
  const config = JSON.parse(source.contents);
  config.android.permissions.push('android.permission.CAMERA');
  source.contents = JSON.stringify(config);
  assert.deepEqual(nativeDifferences(baseline, current), [
    'contents:expoConfig',
  ]);
});
