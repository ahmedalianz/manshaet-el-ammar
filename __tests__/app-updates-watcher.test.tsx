import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { AppState, type AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';
import { AppUpdatesWatcher } from '../src/features/updates/AppUpdatesWatcher';
import { act, render, screen, waitFor } from './helpers/render';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
  UpdateCheckResultNotAvailableReason: {
    NO_UPDATE_AVAILABLE_ON_SERVER: 'noUpdateAvailableOnServer',
  },
}));

const mockedUpdates = jest.mocked(Updates);
const fakeManifest = { id: 'test-update-id' } as unknown as Updates.Manifest;

const unavailableCheck: Updates.UpdateCheckResult = {
  isAvailable: false,
  isRollBackToEmbedded: false,
  manifest: undefined,
  reason:
    Updates.UpdateCheckResultNotAvailableReason.NO_UPDATE_AVAILABLE_ON_SERVER,
};

const availableCheck: Updates.UpdateCheckResult = {
  isAvailable: true,
  isRollBackToEmbedded: false,
  manifest: fakeManifest,
  reason: undefined,
};

const noNewFetch: Updates.UpdateFetchResult = {
  isNew: false,
  isRollBackToEmbedded: false,
  manifest: undefined,
};

const newFetch: Updates.UpdateFetchResult = {
  isNew: true,
  isRollBackToEmbedded: false,
  manifest: fakeManifest,
};

describe('AppUpdatesWatcher', () => {
  let appStateListener: ((state: AppStateStatus) => void) | null = null;

  beforeEach(() => {
    jest.clearAllMocks();
    appStateListener = null;
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        appStateListener = listener;
        return { remove: jest.fn() };
      });
    mockedUpdates.checkForUpdateAsync.mockResolvedValue(unavailableCheck);
    mockedUpdates.fetchUpdateAsync.mockResolvedValue(noNewFetch);
    mockedUpdates.reloadAsync.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not check for updates when disabled', async () => {
    await render(<AppUpdatesWatcher enabled={false} />);
    expect(mockedUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('downloads silently without a feedback provider or restarting the active app', async () => {
    mockedUpdates.checkForUpdateAsync.mockResolvedValue(availableCheck);
    mockedUpdates.fetchUpdateAsync.mockResolvedValue(newFetch);
    await render(<AppUpdatesWatcher enabled />);
    await waitFor(() =>
      expect(mockedUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1),
    );
    expect(screen.queryByText('في تحديث جديد للتطبيق')).toBeNull();
    expect(mockedUpdates.reloadAsync).not.toHaveBeenCalled();
    appStateListener?.('active');
    expect(mockedUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('respects foreground cooldown before retrying when no update was downloaded', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await render(<AppUpdatesWatcher enabled cooldownMs={60_000} />);
    await waitFor(() =>
      expect(mockedUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1),
    );
    await act(async () => {
      appStateListener?.('active');
    });
    expect(mockedUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_060_001);
    await act(async () => {
      appStateListener?.('active');
    });
    expect(mockedUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
    expect(mockedUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('silently retries a failed download on a later foreground check', async () => {
    mockedUpdates.checkForUpdateAsync.mockResolvedValue(availableCheck);
    mockedUpdates.fetchUpdateAsync
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(newFetch);
    await render(<AppUpdatesWatcher enabled cooldownMs={0} />);
    await waitFor(() =>
      expect(mockedUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1),
    );
    await act(async () => {
      appStateListener?.('active');
    });
    expect(mockedUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(2);
    await act(async () => {
      appStateListener?.('active');
    });
    expect(mockedUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(2);
    expect(mockedUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(screen.queryByText('في تحديث جديد للتطبيق')).toBeNull();
  });
});
