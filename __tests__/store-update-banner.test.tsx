import React from 'react';
import { afterEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking, Platform } from 'react-native';
import { render, screen, waitFor, fireEvent } from './helpers/render';
import { StoreUpdateBanner } from '../src/features/updates/StoreUpdateBanner';
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
const mockNative: { nativeBuildVersion: string; missing?: boolean } = {
  nativeBuildVersion: '8',
};
const mockUpdates = {
  runtimeVersion: '34438c59a91643d6161040ca49acef7e05a0a823',
};
jest.mock('expo-updates', () => ({
  get runtimeVersion() {
    return mockUpdates.runtimeVersion;
  },
}));
jest.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: () => (mockNative.missing ? null : mockNative),
}));
jest.mock('../src/features/photos/api', () => ({
  getPhotoApiUrl: () => 'https://test.invalid',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('../src/components/ui/Motion', () => ({
  MotionPressable:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}));
const runtime = globalThis as typeof globalThis & { __DEV__: boolean };
const originalDev = runtime.__DEV__;
const originalFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch')!;
const originalOS = Platform.OS;
afterEach(async () => {
  runtime.__DEV__ = originalDev;
  Object.defineProperty(globalThis, 'fetch', originalFetch);
  Object.defineProperty(Platform, 'OS', {
    value: originalOS,
    configurable: true,
  });
  mockNative.nativeBuildVersion = '8';
  mockNative.missing = false;
  mockUpdates.runtimeVersion = '34438c59a91643d6161040ca49acef7e05a0a823';
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});
async function mount(code: number, installed = '8') {
  runtime.__DEV__ = false;
  Object.defineProperty(Platform, 'OS', {
    value: 'android',
    configurable: true,
  });
  mockNative.nativeBuildVersion = installed;
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: jest.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: async () => ({ versionCode: code }),
    } as Response),
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
  return render(<StoreUpdateBanner />);
}
it('keeps the banner hidden until the Play release is activated', async () => {
  await mount(0);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByLabelText('حدّث الآن')).toBeNull();
});
it('shows the banner on the version 8 runtime without ExpoApplication', async () => {
  mockNative.missing = true;
  await mount(11);
  await waitFor(() => expect(screen.getByLabelText('حدّث الآن')).toBeTruthy());
});
it('does not guess the installed version for an unknown runtime without ExpoApplication', async () => {
  mockNative.missing = true;
  mockUpdates.runtimeVersion = 'unknown';
  await mount(11);
  expect(fetch).not.toHaveBeenCalled();
});
it('prompts version 8 to install version 11 and opens the correct store listing', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await AsyncStorage.setItem('store-update.dismissed.11', String(Date.now()));
  await mount(11);
  await waitFor(() => expect(screen.getByLabelText('حدّث الآن')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('حدّث الآن'));
  expect(open).toHaveBeenCalledWith(
    'https://play.google.com/store/apps/details?id=com.ahmedalianz.manshaetelammar',
  );
  expect(screen.queryByLabelText('لاحقًا')).toBeNull();
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
  const modal = screen.getByTestId('store-update-modal');
  await fireEvent(modal, 'requestClose');
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
  expect(modal.props.transparent).toBe(true);
});
it('keeps the update modal visible when opening Google Play fails', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('unavailable'));
  await mount(11);
  await waitFor(() => expect(screen.getByLabelText('حدّث الآن')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('حدّث الآن'));
  await waitFor(() =>
    expect(screen.getByText('تعذر فتح المتجر. حاول تاني.')).toBeTruthy(),
  );
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
});
it('does not show an old-build banner on version 11', async () => {
  await mount(11, '11');
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('حدّث الآن')).toBeNull();
});
