// Verified production runtimes predating the published native release 12.
// Some version-7 and version-8 builds share a runtime; version codes alone
// cannot identify the binary. Newer/unknown runtimes are never forced here.
const requiredRuntimes = new Set([
  '91b6712466accfb2839443d27ceb8a23249a7ffb',
  'e78ef3786da48ace5bec946d12ca3fde1f22c97a',
  '34438c59a91643d6161040ca49acef7e05a0a823',
  '6f70535b6b799022bf9fefcf63188dae3f9750f4',
]);
export function requiredStoreVersion(
  runtime: string | null | undefined,
  installed?: number,
) {
  // 11 and 12 share a runtime. A verified native version always wins.
  if (Number.isInteger(installed) && installed! > 0)
    return installed! < 12 ? 12 : 0;
  // Only unambiguously obsolete runtimes can be used as a fallback.
  return runtime && requiredRuntimes.has(runtime) ? 12 : 0;
}
