import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

const DEFAULT_CHECK_COOLDOWN_MS = 5 * 60 * 1000;

export type AppUpdatesWatcherProps = {
  /** Overrides automatic environment detection (used in tests). */
  enabled?: boolean;
  /** Minimum interval between foreground-resume checks. */
  cooldownMs?: number;
};

/**
 * Checks for EAS OTA updates on mount and foreground resume without blocking startup,
 * caches downloads silently for the next launch without interrupting active work.
 */
export function AppUpdatesWatcher({
  enabled = !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled,
  cooldownMs = DEFAULT_CHECK_COOLDOWN_MS,
}: AppUpdatesWatcherProps) {
  const checkingRef = useRef(false);
  const downloadedRef = useRef(false);
  const lastCheckAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    async function checkAndFetch(respectCooldown: boolean) {
      if (checkingRef.current || downloadedRef.current) return;
      const now = Date.now();
      if (respectCooldown && now - lastCheckAtRef.current < cooldownMs) return;

      checkingRef.current = true;
      lastCheckAtRef.current = now;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!active || !result.isAvailable) return;
        const fetched = await Updates.fetchUpdateAsync();
        if (active && fetched.isNew) downloadedRef.current = true;
      } catch {
        // Silent background check: connectivity or update-server errors must not disrupt users.
      } finally {
        checkingRef.current = false;
      }
    }

    void checkAndFetch(false);
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkAndFetch(true);
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled, cooldownMs]);

  return null;
}
