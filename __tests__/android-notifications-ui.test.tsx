jest.mock('../src/features/updates/legacyRuntime', () => ({
  isLegacyAndroidRuntime: jest.fn(() => false),
}));
import React from 'react';
import { beforeEach, afterEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from './helpers/render';
import {
  AndroidNotifications,
  NotificationSettings,
} from '../src/features/notifications/AndroidNotifications.android';
import { photoRequest } from '../src/features/photos/api';
import * as Notifications from 'expo-notifications';

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    executionEnvironment: 'standalone',
    easConfig: { projectId: 'project' },
  },
}));
jest.mock('../src/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { uid: 'owner' },
    initializing: false,
    isAdmin: false,
  }),
}));
jest.mock('../src/features/provider/ProviderContext', () => ({
  useProviderState: () => ({ refreshMyServices: jest.fn() }),
}));
jest.mock('../src/features/photos/api', () => ({ photoRequest: jest.fn() }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => ({})),
  getExpoPushTokenAsync: jest.fn(async () => ({
    data: 'ExponentPushToken[test]',
  })),
  setNotificationHandler: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponseAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({
    remove: jest.fn(),
  })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
}));
import { isLegacyAndroidRuntime } from '../src/features/updates/legacyRuntime';
const denied = {
  status: 'denied',
  granted: false,
  canAskAgain: true,
  expires: 'never',
} as Notifications.NotificationPermissionsStatus;
const granted = {
  ...denied,
  status: 'granted',
  granted: true,
} as Notifications.NotificationPermissionsStatus;
beforeEach(async () => {
  jest.mocked(isLegacyAndroidRuntime).mockReturnValue(false);
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(denied);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue(denied);
  jest.mocked(photoRequest).mockResolvedValue({ ok: true });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
});
afterEach(() => {
  jest.restoreAllMocks();
});
async function mount() {
  return render(
    <AndroidNotifications>
      <NotificationSettings />
    </AndroidNotifications>,
  );
}
it('automatically requests askable permission and lets the user explicitly retry inside the app', async () => {
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await mount();
  await waitFor(() =>
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1),
  );
  await waitFor(() =>
    expect(
      screen.getByText('فعّل الإشعارات عشان توصلك نتيجة مراجعة خدماتك.'),
    ).toBeTruthy(),
  );
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue(granted);
  await fireEvent.press(screen.getByLabelText('تفعيل الإشعارات'));
  await waitFor(() =>
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(2),
  );
  await waitFor(() => expect(photoRequest).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText('إشعارات خدماتك')).toBeNull());
  expect(settings).not.toHaveBeenCalled();
});
it('offers settings only when Android cannot show the permission dialog again', async () => {
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ ...denied, canAskAgain: false });
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await mount();
  await waitFor(() =>
    expect(screen.getByLabelText('فتح إعدادات الإشعارات')).toBeTruthy(),
  );
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('فتح إعدادات الإشعارات'));
  expect(settings).toHaveBeenCalledTimes(1);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(granted);
  await act(async () => {
    jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1]('active');
  });
  await waitFor(() => expect(photoRequest).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText('إشعارات خدماتك')).toBeNull());
});
it('hides the success banner and avoids server registration on every foreground resume', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(granted);
  await mount();
  await waitFor(() => expect(photoRequest).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText('إشعارات خدماتك')).toBeNull());
  await act(async () => {
    jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1]('active');
  });
  expect(photoRequest).toHaveBeenCalledTimes(1);
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});

it('does not request or register notifications on the version 8 runtime', async () => {
  jest.mocked(isLegacyAndroidRuntime).mockReturnValue(true);
  await mount();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  expect(photoRequest).not.toHaveBeenCalled();
  expect(screen.queryByText('إشعارات خدماتك')).toBeNull();
});
