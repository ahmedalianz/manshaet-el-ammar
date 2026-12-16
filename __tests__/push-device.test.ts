import { jest, test, expect } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { photoRequest } from '../src/features/photos/api';
import {
  detachPushDevice,
  serializePushDevice,
  pushSession,
  PUSH_TOKEN_KEY,
} from '../src/features/notifications/device.android';
jest.mock('../src/features/photos/api', () => ({ photoRequest: jest.fn() }));
test('sign-out invalidates preparations immediately and waits for token registration before detaching', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const before = pushSession();
  const registration = serializePushDevice(async () => {
    await gate;
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, 'ExpoPushToken[test]');
  });
  const removal = detachPushDevice();
  expect(pushSession()).toBe(before + 1);
  expect(photoRequest).not.toHaveBeenCalled();
  release();
  await registration;
  await removal;
  expect(photoRequest).toHaveBeenCalledWith('/v1/push/device', {
    method: 'DELETE',
    body: JSON.stringify({ token: 'ExpoPushToken[test]' }),
  });
  expect(await AsyncStorage.getItem(PUSH_TOKEN_KEY)).toBeNull();
});
test('failed detach keeps the token so sign-out can safely retry', async () => {
  await AsyncStorage.setItem(PUSH_TOKEN_KEY, 'ExpoPushToken[test]');
  jest.mocked(photoRequest).mockRejectedValueOnce(new Error('offline'));
  await expect(detachPushDevice()).rejects.toThrow('offline');
  expect(await AsyncStorage.getItem(PUSH_TOKEN_KEY)).toBe(
    'ExpoPushToken[test]',
  );
  await detachPushDevice();
});
