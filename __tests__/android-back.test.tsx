import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { AppState, BackHandler, Platform, ToastAndroid } from 'react-native';
import { render } from './helpers/render';
import { router } from 'expo-router';
import { AndroidBackBoundary } from '../src/features/navigation/AndroidBackBoundary';
let mockPath = '/';
jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(), replace: jest.fn() },
  usePathname: () => mockPath,
}));
let handler: () => boolean | null | undefined;
const remove = jest.fn();
const removeAppState = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockPath = '/';
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(router.canGoBack).mockReturnValue(false);
  jest.spyOn(Date, 'now').mockReturnValue(10000);
  jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
  jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: removeAppState });
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, callback) => {
      handler = () => callback({ type: 'hardwareBackPress', timeStamp: 0 });
      return { remove };
    });
});
afterEach(() => {
  jest.restoreAllMocks();
});
describe('Android back fallback', () => {
  it('prompts once at Home and exits on a second press within two seconds', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp');
    await render(<AndroidBackBoundary />);
    expect(handler()).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    expect(ToastAndroid.show).toHaveBeenCalledWith(
      'اضغط رجوع مرة تانية للخروج',
      ToastAndroid.SHORT,
    );
    jest.mocked(Date.now).mockReturnValue(11999);
    expect(handler()).toBe(true);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(ToastAndroid.show).toHaveBeenCalledTimes(1);
  });
  it('requires a fresh confirmation after the time window expires', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp');
    await render(<AndroidBackBoundary />);
    handler();
    jest.mocked(Date.now).mockReturnValue(12001);
    handler();
    expect(exit).not.toHaveBeenCalled();
    expect(ToastAndroid.show).toHaveBeenCalledTimes(2);
  });
  it('clears exit confirmation when the app leaves the foreground', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp');
    await render(<AndroidBackBoundary />);
    handler();
    jest.mocked(AppState.addEventListener).mock.calls[0][1]('background');
    handler();
    expect(exit).not.toHaveBeenCalled();
    expect(ToastAndroid.show).toHaveBeenCalledTimes(2);
  });
  it('clears exit confirmation after navigating away and returning Home', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp');
    const { rerender } = await render(<AndroidBackBoundary />);
    handler();
    mockPath = '/more';
    await rerender(<AndroidBackBoundary />);
    mockPath = '/';
    await rerender(<AndroidBackBoundary />);
    handler();
    expect(exit).not.toHaveBeenCalled();
    expect(ToastAndroid.show).toHaveBeenCalledTimes(2);
  });
  it('allows normal stacked navigation and screen guards to handle Back', async () => {
    mockPath = '/provider/add';
    jest.mocked(router.canGoBack).mockReturnValue(true);
    await render(<AndroidBackBoundary />);
    expect(handler()).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });
  it.each([
    '/explore',
    '/more',
    '/my-services',
    '/provider/add',
    '/provider/sign-in',
    '/provider/success',
    '/account/profile',
    '/admin',
    '/info/privacy',
    '/category/plumbing',
    '/provider/provider-1',
  ])('returns a history-free %s to Home', async (path) => {
    mockPath = path;
    await render(<AndroidBackBoundary />);
    expect(handler()).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/(tabs)');
  });
  it('uses the latest route without reordering hardware listeners and cleans up', async () => {
    const { rerender, unmount } = await render(<AndroidBackBoundary />);
    mockPath = '/info/contact';
    await rerender(<AndroidBackBoundary />);
    expect(BackHandler.addEventListener).toHaveBeenCalledTimes(1);
    handler();
    expect(router.replace).toHaveBeenCalledWith('/(tabs)');
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(removeAppState).toHaveBeenCalledTimes(1);
  });
  it('does not intercept iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<AndroidBackBoundary />);
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
  });
});
