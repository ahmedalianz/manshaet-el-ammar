import { createFingerprintAsync } from '@expo/fingerprint';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = JSON.parse(
  await readFile(
    new URL('./play-android-runtime.json', import.meta.url),
    'utf8',
  ),
);

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}

export function nativeSources(fingerprint) {
  return new Map(
    fingerprint.sources.flatMap((source) => {
      const key = `${source.type}:${source.filePath ?? source.id}`;
      // These inputs changed for the PWA but do not alter the Android binary.
      if (
        source.filePath === '.gitignore' ||
        source.id === 'packageJson:scripts'
      )
        return [];
      if (source.id === 'expoConfig') {
        const config = JSON.parse(source.contents);
        delete config.web;
        return [[key, JSON.stringify(canonical(config))]];
      }
      return [[key, source.hash ?? null]];
    }),
  );
}

export function nativeDifferences(baselineFingerprint, currentFingerprint) {
  const expected = nativeSources(baselineFingerprint);
  const actual = nativeSources(currentFingerprint);
  return [...new Set([...expected.keys(), ...actual.keys()])].filter(
    (key) =>
      !expected.has(key) ||
      !actual.has(key) ||
      expected.get(key) !== actual.get(key),
  );
}

async function main() {
  process.env.PLAY_STORE_OTA = '1';
  const fingerprint = await createFingerprintAsync(root, {
    platforms: ['android'],
  });
  const differences = nativeDifferences(baseline, fingerprint);
  if (differences.length) {
    console.error(
      `Cannot publish to the existing Play build: native inputs changed:\n${differences.join('\n')}`,
    );
    process.exit(1);
  }

  // Assert the resolved Expo config targets the Play runtime, before any upload.
  const configResult = spawnSync(
    process.execPath,
    ['node_modules/expo/bin/cli', 'config', '--type', 'public', '--json'],
    {
      cwd: root,
      env: process.env,
      encoding: 'utf8',
    },
  );
  if (configResult.status !== 0) {
    process.stderr.write(configResult.stderr);
    process.exit(configResult.status ?? 1);
  }
  const config = JSON.parse(configResult.stdout);
  if (config.android?.runtimeVersion !== baseline.runtimeVersion)
    throw new Error('Play runtime override was not applied.');
  console.log(
    `Native compatibility verified for Play build ${baseline.buildId}.`,
  );
  console.log(`Android OTA runtime: ${baseline.runtimeVersion}`);

  const args = process.argv.slice(2);
  if (args[0] === '--check') process.exit(0);
  // Accept only a message so callers cannot accidentally change channel/platform.
  if (
    args.length !== 2 ||
    !['--message', '-m'].includes(args[0]) ||
    !args[1].trim()
  ) {
    console.error(
      'Usage: npm run update:play:android -- --message "Describe this update"',
    );
    process.exit(1);
  }
  const result = spawnSync(
    'npx',
    [
      'eas-cli@latest',
      'update',
      '--channel',
      'production',
      '--platform',
      'android',
      '--environment',
      'production',
      '--message',
      args[1],
    ],
    {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
    },
  );
  if (result.error) console.error(result.error.message);
  process.exit(result.status ?? 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
