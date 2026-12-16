import { Platform } from 'react-native';
import { runtimeVersion } from 'expo-updates';

// Verified native runtime of the Play Store version-8 binary.
export function isLegacyAndroidRuntime() {
  return (
    Platform.OS === 'android' &&
    runtimeVersion === '34438c59a91643d6161040ca49acef7e05a0a823'
  );
}
