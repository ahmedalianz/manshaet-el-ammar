import { requireOptionalNativeModule } from 'expo-modules-core';

/** Read the installed binary; OTA config and runtime hashes are not version codes. */
export function installedNativeBuildVersion() {
  const value = Number(
    requireOptionalNativeModule<{ nativeBuildVersion: string }>(
      'ExpoApplication',
    )?.nativeBuildVersion,
  );
  return Number.isInteger(value) && value > 0 ? value : undefined;
}
