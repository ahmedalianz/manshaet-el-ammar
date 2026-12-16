import { test, expect, jest, beforeEach } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notificationPermission } from '../src/features/notifications/permission.android';
import type * as Notifications from 'expo-notifications';
const denied = {
  granted: false,
  status: 'denied',
  canAskAgain: true,
  expires: 'never',
} as Notifications.NotificationPermissionsStatus;
const undetermined = {
  ...denied,
  status: 'undetermined',
} as Notifications.NotificationPermissionsStatus;
function api(permission = undetermined) {
  return {
    getPermissionsAsync: jest
      .fn<() => Promise<Notifications.NotificationPermissionsStatus>>()
      .mockResolvedValue(permission),
    requestPermissionsAsync: jest
      .fn<() => Promise<Notifications.NotificationPermissionsStatus>>()
      .mockResolvedValue(denied),
  };
}
beforeEach(async () => {
  await AsyncStorage.clear();
});
test('asks automatically once, deduplicates concurrent callers, and remembers refusal', async () => {
  const notifications = api();
  await Promise.all([
    notificationPermission(notifications, true),
    notificationPermission(notifications, true),
  ]);
  expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  await notificationPermission(notifications, true);
  expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});
test('an upgrade reporting denied but askable still gets its first automatic prompt', async () => {
  const notifications = api(denied);
  await notificationPermission(notifications, true);
  expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});
test('blocked and granted permission never trigger another system prompt', async () => {
  for (const permission of [
    { ...denied, canAskAgain: false },
    {
      ...denied,
      granted: true,
      status: 'granted',
    } as Notifications.NotificationPermissionsStatus,
  ]) {
    const notifications = api(permission);
    await notificationPermission(notifications, true);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  }
});
test('passive token refresh does not prompt', async () => {
  const notifications = api();
  await notificationPermission(notifications, false);
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});
test('an explicit enable action can ask again after an earlier refusal', async () => {
  const notifications = api(denied);
  await notificationPermission(notifications, true);
  await notificationPermission(notifications, 'manual');
  expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(2);
});
