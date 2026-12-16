jest.mock('../src/features/updates/legacyRuntime', () => ({
  isLegacyAndroidRuntime: jest.fn(() => false),
}));
import { beforeEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { WhatsNewStories } from '../src/features/updates/WhatsNewStories';
import {
  markStorySeen,
  unseenStoryIds,
} from '../src/features/updates/storyHistory';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { isLegacyAndroidRuntime } from '../src/features/updates/legacyRuntime';
const ids = [
  'service-photos',
  'admin-notes',
  'service-status',
  'photography-and-lawyers',
  'private-ratings',
];
beforeEach(async () => {
  jest.mocked(isLegacyAndroidRuntime).mockReturnValue(false);
  await AsyncStorage.clear();
});

it('shows unseen stories including service status after the original labs/admin stories', async () => {
  await AsyncStorage.setItem(
    'directory.whats-new.laboratories-and-admin-notes-v1',
    'seen',
  );
  expect(await unseenStoryIds(ids)).toEqual([
    'service-photos',
    'service-status',
    'photography-and-lawyers',
    'private-ratings',
  ]);
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 4')).toBeTruthy(),
  );
  expect(screen.getByLabelText(/الآن يمكنك إضافة حتى ٣ صور/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
  expect(screen.getByLabelText(/تابع حالة خدماتك/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
  expect(screen.getByLabelText(/خدمات جديدة في التطبيق/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
  expect(screen.getByLabelText(/الآن يمكنك تقييم الخدمات/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'ابدأ الاستخدام' }));
  await waitFor(async () => expect(await unseenStoryIds(ids)).toEqual([]));
});

it('shows the new categories without replaying earlier stories for users who saw v2', async () => {
  await AsyncStorage.setItem(
    'directory.whats-new.laboratories-admin-notes-and-service-status-v2',
    'seen',
  );
  expect(await unseenStoryIds(ids)).toEqual([
    'service-photos',
    'photography-and-lawyers',
    'private-ratings',
  ]);
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 3')).toBeTruthy(),
  );
  expect(screen.getByLabelText(/الآن يمكنك إضافة حتى ٣ صور/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
  expect(screen.getByLabelText(/خدمات جديدة في التطبيق/)).toBeTruthy();
  expect(screen.queryByLabelText(/تابع حالة خدماتك/)).toBeNull();
});

it('offers all active stories to new users and preserves unseen slides after an early close', async () => {
  expect(await unseenStoryIds(ids)).toEqual(ids);
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 5')).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
  await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
  await waitFor(async () =>
    expect(await unseenStoryIds(ids)).toEqual([
      'service-status',
      'photography-and-lawyers',
      'private-ratings',
    ]),
  );
});

it('migrates the older photos release without hiding unrelated new stories', async () => {
  await AsyncStorage.setItem(
    'directory.whats-new.laboratories-and-service-photos-v1',
    'seen',
  );
  expect(await unseenStoryIds(ids)).toEqual([
    'admin-notes',
    'service-status',
    'photography-and-lawyers',
    'private-ratings',
  ]);
});

it('shows only the photo story when the other active stories were already seen', async () => {
  await Promise.all(
    [
      'laboratories',
      'admin-notes',
      'service-status',
      'photography-and-lawyers',
      'private-ratings',
    ].map(markStorySeen),
  );
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 1')).toBeTruthy(),
  );
  expect(screen.getByLabelText(/الآن يمكنك إضافة حتى ٣ صور/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'ابدأ الاستخدام' }));
  await waitFor(async () => expect(await unseenStoryIds(ids)).toEqual([]));
});

it('tracks story IDs independently so future additions do not replay older ones', async () => {
  await Promise.all(ids.map(markStorySeen));
  expect(await unseenStoryIds([...ids, 'future-update'])).toEqual([
    'future-update',
  ]);
});

it('shows only ratings once when all previous active stories were seen', async () => {
  await Promise.all(
    ids.filter((id) => id !== 'private-ratings').map(markStorySeen),
  );
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 1')).toBeTruthy(),
  );
  expect(screen.getByLabelText(/الآن يمكنك تقييم الخدمات/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'ابدأ الاستخدام' }));
  await waitFor(async () => expect(await unseenStoryIds(ids)).toEqual([]));
});

it('shows the restored service-status story once without replaying seen stories', async () => {
  await Promise.all(
    ids.filter((id) => id !== 'service-status').map(markStorySeen),
  );
  await render(<WhatsNewStories ready />);
  await waitFor(() =>
    expect(screen.getByLabelText('التحديث 1 من 1')).toBeTruthy(),
  );
  expect(screen.getByLabelText(/تابع حالة خدماتك/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'ابدأ الاستخدام' }));
  await waitFor(async () => expect(await unseenStoryIds(ids)).toEqual([]));
});

it('does not open stories over the mandatory legacy Play update modal', async () => {
  jest.mocked(isLegacyAndroidRuntime).mockReturnValue(true);
  await render(<WhatsNewStories ready />);
  expect(screen.queryByRole('button', { name: 'التالي' })).toBeNull();
  expect(await unseenStoryIds(ids)).toEqual(ids);
});
