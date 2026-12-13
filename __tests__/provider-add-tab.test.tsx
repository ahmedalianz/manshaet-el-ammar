import { beforeEach, expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { render, screen, fireEvent } from './helpers/render';
import TabLayout from '../src/app/(tabs)/_layout';
const mockState = {
  role: 'provider' as 'provider' | 'admin' | 'guest',
  userId: 'provider-qa' as string | null,
  initializing: false,
};
jest.mock('../src/features/provider/ProviderContext', () => ({
  useProviderState: () => mockState,
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Tabs: Object.assign(
    ({ tabBar }: { tabBar?: (props: object) => ReactNode }) =>
      tabBar?.({}) ?? null,
    { Screen: () => null },
  ),
}));
jest.mock('expo-router/js-tabs', () => ({
  BottomTabBar: () => {
    const { View } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <View testID="standard-tab-bar" />;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
beforeEach(() => {
  jest.clearAllMocks();
  mockState.role = 'provider';
  mockState.userId = 'provider-qa';
  mockState.initializing = false;
});
it.each(['provider', 'admin'] as const)(
  'shows the %s add action and opens the existing role-aware form',
  async (role) => {
    mockState.role = role;
    await render(<TabLayout />);
    expect(screen.getByTestId('standard-tab-bar')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة خدمة' }));
    expect(router.push).toHaveBeenCalledWith('/provider/add');
  },
);
it('hides the add action for guests', async () => {
  mockState.role = 'guest';
  mockState.userId = null;
  await render(<TabLayout />);
  expect(screen.queryByRole('button', { name: 'إضافة خدمة' })).toBeNull();
});
it('hides the action while authentication is initializing or the account has signed out', async () => {
  mockState.initializing = true;
  const view = await render(<TabLayout />);
  expect(screen.queryByRole('button', { name: 'إضافة خدمة' })).toBeNull();
  mockState.initializing = false;
  mockState.userId = null;
  await view.rerender(<TabLayout />);
  expect(screen.queryByRole('button', { name: 'إضافة خدمة' })).toBeNull();
});
