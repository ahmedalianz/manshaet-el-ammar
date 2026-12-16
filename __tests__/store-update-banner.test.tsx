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
it('keeps the known legacy binary gated even if the policy is empty', async () => {
  await mount(0);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
});
it('shows the mandatory Play modal before the policy request resolves', async () => {
  runtime.__DEV__ = false;
  Object.defineProperty(Platform, 'OS', {
    value: 'android',
    configurable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: jest
      .fn<typeof fetch>()
      .mockImplementation(() => new Promise(() => {})),
  });
  await render(<StoreUpdateBanner />);
  expect(screen.getByTestId('store-update-modal')).toBeTruthy();
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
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
it('does not force the current version 12', async () => {
  mockUpdates.runtimeVersion = 'version-12-runtime';
  await mount(12, '12');
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByLabelText('حدّث الآن')).toBeNull();
});

it.each([
  '91b6712466accfb2839443d27ceb8a23249a7ffb',
  'e78ef3786da48ace5bec946d12ca3fde1f22c97a',
  '34438c59a91643d6161040ca49acef7e05a0a823',
  '6f70535b6b799022bf9fefcf63188dae3f9750f4',
  'a4389664c2037c736db4c7baea090da6f55716ab',
])(
  'requires a store update with no Later or Back dismissal on runtime %s',
  async (value) => {
    mockUpdates.runtimeVersion = value;
    mockNative.missing = value !== 'a4389664c2037c736db4c7baea090da6f55716ab';
    await mount(12, '11');
    expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
    expect(screen.queryByText('لاحقًا')).toBeNull();
    await fireEvent(screen.getByTestId('store-update-modal'), 'requestClose');
    expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
  },
);

it.each(['12', '13'])(
  'does not block native %s on the shared 11/12 runtime when target is 12',
  async (version) => {
    mockUpdates.runtimeVersion = 'a4389664c2037c736db4c7baea090da6f55716ab';
    await mount(12, version);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByLabelText('حدّث الآن')).toBeNull();
  },
);
it('forces native 12 only after the server activates published release 13', async () => {
  mockUpdates.runtimeVersion = 'a4389664c2037c736db4c7baea090da6f55716ab';
  await mount(13, '12');
  await waitFor(() => expect(screen.getByLabelText('حدّث الآن')).toBeTruthy());
  expect(screen.queryByText('لاحقًا')).toBeNull();
});
it('does not force native 13 to update to itself', async () => {
  mockUpdates.runtimeVersion = 'future-runtime';
  await mount(13, '13');
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByLabelText('حدّث الآن')).toBeNull();
});
