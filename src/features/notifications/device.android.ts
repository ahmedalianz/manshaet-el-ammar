import AsyncStorage from '@react-native-async-storage/async-storage';
import { photoRequest } from '../photos/api';
export const PUSH_TOKEN_KEY = 'manshaet.android-push-token.v1';
let epoch = 0;
export const pushSession = () => epoch;
let pending: Promise<unknown> = Promise.resolve();
export function serializePushDevice<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const result = pending.then(operation, operation);
  pending = result.catch(() => {});
  return result;
}
export function detachPushDevice() {
  epoch++;
  return serializePushDevice(async () => {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (!token) return;
    await photoRequest('/v1/push/device', {
      method: 'DELETE',
      body: JSON.stringify({ token }),
    });
    await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
  });
}
