import AsyncStorage from '@react-native-async-storage/async-storage';
import type * as Notifications from 'expo-notifications';

const PROMPTED_KEY = 'manshaet.android-notifications-prompted.v1';
let pending: Promise<Notifications.NotificationPermissionsStatus> | null = null;
/** Automatic prompts are once per installation; explicit actions may retry. */
export async function notificationPermission(
  api: Pick<
    typeof Notifications,
    'getPermissionsAsync' | 'requestPermissionsAsync'
  >,
  ask: boolean | 'manual',
) {
  if (pending) return pending;
  const operation = async () => {
    const permission = await api.getPermissionsAsync();
    if (permission.granted || !ask || !permission.canAskAgain)
      return permission;
    if (ask !== 'manual' && (await AsyncStorage.getItem(PROMPTED_KEY)))
      return permission;
    await AsyncStorage.setItem(PROMPTED_KEY, 'true');
    return api.requestPermissionsAsync();
  };
  pending = operation();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
