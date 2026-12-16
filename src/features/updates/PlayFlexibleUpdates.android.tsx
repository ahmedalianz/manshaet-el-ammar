import { useEffect } from 'react';
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFeedback } from '../../components/ui/Feedback';
import { shouldSuggestStoreUpdate } from './storeUpdatePolicy';

type Status = {
  available: boolean;
  downloaded: boolean;
  downloading: boolean;
  versionCode: number;
};
type PlayModule = {
  check: () => Promise<Status>;
  start: () => Promise<boolean>;
  complete: () => Promise<boolean>;
};
export function PlayFlexibleUpdates() {
  const feedback = useFeedback();
  useEffect(() => {
    if (__DEV__) return;
    const api = requireOptionalNativeModule<PlayModule>('PlayAppUpdates');
    if (!api) return;
    const installed = Number(
      requireOptionalNativeModule<{ nativeBuildVersion: string }>(
        'ExpoApplication',
      )?.nativeBuildVersion,
    );
    let active = true;
    let busy = false;
    let lastCheck = 0;
    let downloadPrompted = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const check = async (force = false) => {
      if (
        !active ||
        AppState.currentState !== 'active' ||
        busy ||
        (!force && Date.now() - lastCheck < 5 * 60_000)
      )
        return;
      busy = true;
      lastCheck = Date.now();
      try {
        const status = await api.check();
        if (!active) return;
        if (status.downloaded) {
          if (timer) {
            clearInterval(timer);
            timer = undefined;
          }
          if (downloadPrompted) return;
          downloadPrompted = true;
          feedback.show(
            'التحديث جاهز',
            'احفظ أي بيانات بتكتبها، وأعد تشغيل التطبيق لتثبيت التحديث.',
            [
              {
                text: 'لاحقًا',
                style: 'cancel',
                onPress: () => {
                  downloadPrompted = false;
                },
              },
              {
                text: 'إعادة التشغيل',
                onPress: () => {
                  void api.complete().catch(() => {
                    downloadPrompted = false;
                    feedback.show(
                      'تعذر تثبيت التحديث',
                      'جرّب إعادة التشغيل لاحقًا.',
                    );
                  });
                },
              },
            ],
            { key: 'play-update-ready' },
          );
          return;
        }
        if (status.downloading) {
          startPolling();
          return;
        }
        if (timer) {
          clearInterval(timer);
          timer = undefined;
        }
        const dismissed = Number(
          await AsyncStorage.getItem(
            `play-update.dismissed.${status.versionCode}`,
          ),
        );
        if (
          !active ||
          !status.available ||
          !shouldSuggestStoreUpdate(installed, status.versionCode, dismissed)
        )
          return;
        // Snooze before presenting: a cancelled Google dialog must not loop on resume.
        await AsyncStorage.setItem(
          `play-update.dismissed.${status.versionCode}`,
          String(Date.now()),
        );
        if (!active) return;
        feedback.show(
          'في تحديث جديد متاح',
          'نزّل التحديث من Google Play، وتقدر تكمّل استخدام التطبيق أثناء التنزيل.',
          [
            { text: 'لاحقًا', style: 'cancel' },
            {
              text: 'تنزيل التحديث',
              onPress: () => {
                void api
                  .start()
                  .then((started) => {
                    if (active && started) startPolling();
                  })
                  .catch(() =>
                    feedback.show(
                      'تعذر بدء التحديث',
                      'افتح Google Play أو حاول تاني لاحقًا.',
                    ),
                  );
              },
            },
          ],
          { key: 'play-update-available' },
        );
      } catch {
        /* Play unavailable, offline, sideloaded or ineligible track: leave app usable. */
      } finally {
        busy = false;
      }
    };
    function startPolling() {
      if (!timer && active) timer = setInterval(() => void check(true), 15_000);
    }
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      if (timer) clearInterval(timer);
      subscription.remove();
    };
  }, [feedback]);
  return null;
}
