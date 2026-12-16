// Isolate the banner-only OTA from notification/native changes in the working tree.
import {
  mkdtempSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  symlinkSync,
  mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'ammar-v8-banner-'));
const archive = spawnSync('git', ['archive', '060a555'], {
  cwd: root,
  maxBuffer: 100 * 1024 * 1024,
});
if (archive.status !== 0)
  throw new Error('Cannot read the reviewed pre-notification release baseline');
const extracted = spawnSync('tar', ['-xf', '-', '-C', directory], {
  input: archive.stdout,
});
if (extracted.status !== 0)
  throw new Error('Cannot prepare isolated OTA checkout');
for (const name of [
  'StoreUpdateBanner.tsx',
  'storeUpdatePolicy.ts',
  'nativeBuildVersion.ts',
  'requiredStoreRelease.ts',
  'legacyRuntime.ts',
  'AppUpdatesWatcher.tsx',
])
  copyFileSync(
    join(root, 'src/features/updates', name),
    join(directory, 'src/features/updates', name),
  );
const layout = join(directory, 'src/app/_layout.tsx');
// Keep the baseline story assets; suppress this competing modal on legacy Android.
const stories = join(directory, 'src/features/updates/WhatsNewStories.tsx');
const storySource = readFileSync(stories, 'utf8');
const storySignature =
  'export function WhatsNewStories({ ready }: { ready: boolean }) {';
if (!storySource.includes(storySignature))
  throw new Error('Baseline stories changed');
writeFileSync(
  stories,
  "import { isLegacyAndroidRuntime } from './legacyRuntime';\n" +
    storySource.replace(
      storySignature,
      'export function WhatsNewStories({ ready: requestedReady }: { ready: boolean }) {\n  const ready = requestedReady && !isLegacyAndroidRuntime();',
    ),
);
let source = readFileSync(layout, 'utf8');
source =
  "import { StoreUpdateBanner } from '../features/updates/StoreUpdateBanner';\n" +
  source;
if (!source.includes('<WhatsNewStories ready='))
  throw new Error('Baseline layout changed; inspect before publishing');
source = source.replace(
  '<WhatsNewStories ready=',
  '{!splashVisible && <StoreUpdateBanner />}\n                    <WhatsNewStories ready=',
);
writeFileSync(layout, source);
// Preserve baseline runtime behavior while avoiding an excess-property error
// in its existing press/hover style callback under the installed RN typings.
const motion = join(directory, 'src/components/ui/Motion.tsx');
writeFileSync(
  motion,
  readFileSync(motion, 'utf8')
    .replace(
      '  const baseStyle = StyleSheet.flatten(\n',
      '  const pressState = { pressed: !disabled && pressed, hovered: !disabled && hovered };\n  const baseStyle = StyleSheet.flatten(\n',
    )
    .replace(
      'style({ pressed: !disabled && pressed, hovered: !disabled && hovered })',
      'style(pressState)',
    ),
);
symlinkSync(resolve(root, 'node_modules'), join(directory, 'node_modules'));
mkdirSync(join(directory, 'android'), { recursive: true });
// Fingerprint hashes still match every native input. Normalize only the physical
// dependency paths introduced by the shared node_modules symlink.
const checker = join(directory, 'scripts/update-play-android.mjs');
let checkerSource = readFileSync(checker, 'utf8');
checkerSource = checkerSource.replace(
  'const key = `${source.type}:${source.filePath ?? source.id}`;',
  "const dependencyPath = source.type === 'package' && source.filePath?.includes('node_modules/') ? 'node_modules/' + source.filePath.split('node_modules/').at(-1) : source.filePath;\n      const key = `${source.type}:${dependencyPath ?? source.id}`;",
);
writeFileSync(checker, checkerSource);
console.log('Prepared banner-only version-8 OTA:', directory);
const check = spawnSync(
  process.execPath,
  ['scripts/update-play-android.mjs', '--check'],
  { cwd: directory, stdio: 'inherit' },
);
if (check.status !== 0)
  throw new Error('Native compatibility check failed. Nothing was published.');
console.log('No OTA published. To publish this verified banner-only checkout:');
console.log(`cd ${directory}`);
console.log(
  'npm run update:play:android -- --message "Update available on Google Play"',
);
