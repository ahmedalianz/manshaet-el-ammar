import { useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { installedNativeBuildVersion } from './nativeBuildVersion';
import { runtimeVersion } from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';
import { MotionPressable } from '../../components/ui/Motion';
import { getPhotoApiUrl } from '../photos/api';
import { PLAY_STORE_URL, shouldSuggestStoreUpdate } from './storeUpdatePolicy';
import { requiredStoreVersion } from './requiredStoreRelease';

/** Uses native build information, never the OTA manifest's versionCode. */
export function StoreUpdateBanner() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  // Known older binaries must not depend on a successful policy fetch.
  const [target, setTarget] = useState(
    !__DEV__ && Platform.OS === 'android'
      ? requiredStoreVersion(runtimeVersion, installedNativeBuildVersion())
      : 0,
  );
  const [error, setError] = useState(false);
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android') return;
    const installed = installedNativeBuildVersion();
    if (!installed) return;
    let active = true;
    let busy = false;
    let checkedAt = 0;
    let controller: AbortController | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      if (busy || Date.now() - checkedAt < 5 * 60_000) return;
      busy = true;
      checkedAt = Date.now();
      controller = new AbortController();
      const signal = controller.signal;
      timeout = setTimeout(() => controller?.abort(), 10_000);
      try {
        const base = getPhotoApiUrl();
        if (!base) return;
        const response = await fetch(`${base}/v1/app-release`, {
          signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as { versionCode: number };
        if (active)
          setTarget(
            shouldSuggestStoreUpdate(installed, data.versionCode, 0)
              ? data.versionCode
              : requiredStoreVersion(
                  runtimeVersion,
                  installedNativeBuildVersion(),
                ),
          );
      } catch {
        /* Offline/store policy failure must not block the app. */
      } finally {
        clearTimeout(timeout);
        busy = false;
      }
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      controller?.abort();
      clearTimeout(timeout);
      subscription.remove();
    };
  }, []);
  if (!target) return null;
  return (
    <Modal
      testID="store-update-modal"
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: 'rgba(5, 22, 35, 0.65)',
          paddingHorizontal: 24,
          paddingTop: Math.max(24, insets.top ?? 0),
          paddingBottom: Math.max(24, insets.bottom),
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 400,
            maxHeight: '90%',
            borderRadius: 28,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
          }}
        >
          <ScrollView
            contentContainerStyle={{
              padding: 24,
              gap: 16,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceContainer,
              }}
            >
              <MaterialCommunityIcons
                name="cellphone-arrow-down"
                size={38}
                color={colors.primaryDark}
              />
            </View>
            <Text
              accessibilityRole="header"
              style={{
                ...typography.screenTitle,
                color: colors.textPrimary,
                textAlign: 'center',
                writingDirection: 'rtl',
              }}
            >
              تحديث التطبيق
            </Text>
            <Text
              style={{
                ...typography.body,
                color: colors.textSecondary,
                textAlign: 'center',
                writingDirection: 'rtl',
              }}
            >
              نسخة جديدة من التطبيق متاحة بتحسينات ومميزات جديدة. حدّث من Google
              Play عشان تكمّل استخدام التطبيق.
            </Text>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="حدّث الآن"
              onPress={() => {
                setError(false);
                void Linking.openURL(PLAY_STORE_URL).catch(() =>
                  setError(true),
                );
              }}
              style={{
                alignSelf: 'stretch',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 52,
                padding: 14,
                borderRadius: 16,
                backgroundColor: colors.actionBackground,
              }}
            >
              <Text
                style={{
                  ...typography.button,
                  color: colors.onPrimary,
                  textAlign: 'center',
                }}
              >
                حدّث الآن
              </Text>
            </MotionPressable>
            {error && (
              <Text
                accessibilityRole="alert"
                style={{
                  ...typography.caption,
                  color: colors.error,
                  textAlign: 'center',
                  writingDirection: 'rtl',
                }}
              >
                تعذر فتح المتجر. حاول تاني.
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
