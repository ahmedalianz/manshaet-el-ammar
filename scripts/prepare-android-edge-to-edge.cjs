/* global __dirname */
const { resolve } = require('node:path');
const { applyNativePatches } = require('../plugins/withAndroidEdgeToEdge');
const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--check')) {
  throw new Error(
    'Usage: node scripts/prepare-android-edge-to-edge.cjs [--check]',
  );
}
const check = args.includes('--check');
const changed = applyNativePatches(resolve(__dirname, '..'), check);
console.log(
  check
    ? 'Native edge-to-edge source patches verified; no build started.'
    : `Native edge-to-edge preparation complete (${changed.join(', ') || 'already applied'}); no build started.`,
);
