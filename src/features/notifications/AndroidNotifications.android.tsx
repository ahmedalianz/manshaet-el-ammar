import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { useProviderState } from '../provider/ProviderContext';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';
import { notificationPermission } from './permission.android';
import { photoRequest } from '../photos/api';
import { isLegacyAndroidRuntime } from '../updates/legacyRuntime';
import {
  PUSH_TOKEN_KEY,
  serializePushDevice,
  pushSession,
} from './device.android';

function notifications() {
  if (isLegacyAndroidRuntime()) return null;
  if (Constants.executionEnvironment === 'storeClient') return null;
  try {
    // Old binaries must still launch until the new notification build is installed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof import('expo-notifications');
  } catch {
    return null;
  }
}
const PermissionContext = createContext<{
  enabled: boolean;
  blocked: boolean;
  busy: boolean;
  message: string;
  enable: () => void;
} | null>(null);

export function AndroidNotifications({ children }: { children?: ReactNode }) {
  const { user, initializing, isAdmin } = useAuth();
  const { refreshMyServices } = useProviderState();
  const [enabled, setEnabled] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkedUser, setCheckedUser] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const generation = useRef(0);
  const submitting = useRef(false);
  const lastTap = useRef<string | null>(null);
  const registered = useRef<string | null>(null);
  const register = async (
    ask: boolean | 'manual',
    session: number,
    forceToken = false,
  ) => {
    const deviceSession = pushSession();
    const api = notifications();
    if (!api || !user) {
      if (ask) throw new Error('الإشعارات محتاجة النسخة الجديدة من التطبيق.');
      return;
    }
    await api.setNotificationChannelAsync('service-reviews-sound-v1', {
      name: 'مراجعة خدماتك',
      importance: api.AndroidImportance.DEFAULT,
      enableVibrate: false,
      sound: 'default',
    });
    const permission = await notificationPermission(api, ask);
    if (session !== generation.current) return;
    setCheckedUser(user.uid);
    setBlocked(!permission.granted && !permission.canAskAgain);
    if (!permission.granted) {
      registered.current = null;
      setEnabled(null);
      if (ask)
        setMessage(
          permission.canAskAgain
            ? 'فعّل الإشعارات عشان توصلك نتيجة مراجعة خدماتك.'
            : 'إذن الإشعارات مقفول من الجهاز. افتح الإعدادات لتفعيله.',
        );
      return;
    }
    // Foreground permission checks are local; don't re-register an unchanged
    // device with the worker on every app resume.
    if (!forceToken && registered.current === user.uid) return;
    setEnabled(null);
    const projectId =
      Constants.easConfig?.projectId ??
      Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) throw new Error('إعدادات الإشعارات مش متاحة حاليًا.');
    const token = (await api.getExpoPushTokenAsync({ projectId })).data;
    if (session !== generation.current) return;
    await serializePushDevice(async () => {
      if (session !== generation.current || deviceSession !== pushSession())
        return;
      await photoRequest('/v1/push/device', {
        method: 'POST',
        body: JSON.stringify({ token, channelId: 'service-reviews-sound-v1' }),
      });
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    });
    if (session !== generation.current || deviceSession !== pushSession())
      return;
    registered.current = user.uid;
    setEnabled(user.uid);
    setMessage('');
  };
  useEffect(() => {
    const session = ++generation.current;
    registered.current = null;
    if (!user || initializing || isAdmin) return;
    submitting.current = true;
    void register(true, session)
      .catch(() => {
        if (session !== generation.current) return;
        setMessage(
          'مش قادرين نسجّل الإشعارات دلوقتي. تقدر تعيد المحاولة من خدماتي.',
        );
      })
      .finally(() => {
        if (session === generation.current) submitting.current = false;
      });
    const api = notifications();
    if (!api) return;
    api.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    const tap = (
      response: import('expo-notifications').NotificationResponse | null,
    ) => {
      if (
        session === generation.current &&
        response?.notification.request.content.data?.type ===
          'service-review' &&
        lastTap.current !== response.notification.request.identifier
      ) {
        lastTap.current = response.notification.request.identifier;
        router.push('/(tabs)/my-services');
        void refreshMyServices?.();
        void api.clearLastNotificationResponseAsync();
      }
    };
    void api.getLastNotificationResponseAsync().then(tap);
    const listener = api.addNotificationResponseReceivedListener(tap);
    const foreground = api.addNotificationReceivedListener(() => {
      void refreshMyServices?.();
    });
    const recheck = (forceToken = false) => {
      if (submitting.current || session !== generation.current) return;
      submitting.current = true;
      void register(false, session, forceToken)
        .catch(() => {})
        .finally(() => {
          if (session === generation.current) submitting.current = false;
        });
    };
    const tokenChanged = api.addPushTokenListener(() => recheck(true));
    const resumed = AppState.addEventListener('change', (state) => {
      if (state === 'active') recheck();
    });
    return () => {
      generation.current = session + 1;
      listener.remove();
      foreground.remove();
      tokenChanged.remove();
      resumed.remove();
    };
    // Registration is session-bound, not tied to public query refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, initializing, isAdmin]);
  const enable = () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setMessage('');
    const action = blocked
      ? Linking.openSettings()
      : register('manual', generation.current);
    void action
      .catch(() =>
        setMessage(
          blocked
            ? 'تعذر فتح الإعدادات. حاول تاني.'
            : 'مش قادرين نفعّل الإشعارات دلوقتي. جرّب تاني.',
        ),
      )
      .finally(() => {
        submitting.current = false;
        setBusy(false);
      });
  };
  return (
    <PermissionContext.Provider
      value={
        user && !initializing && !isAdmin
          ? {
              enabled: enabled === user.uid,
              blocked: checkedUser === user.uid && blocked,
              busy,
              message,
              enable,
            }
          : null
      }
    >
      {children}
    </PermissionContext.Provider>
  );
}

/** Part of the My Services list, never a global header or success banner. */
export function NotificationSettings() {
  const state = useContext(PermissionContext);
  const { colors } = useAppTheme();
  if (isLegacyAndroidRuntime() || !state || state.enabled) return null;
  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          direction: 'rtl',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.surfaceContainer,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons
            name="bell-outline"
            size={24}
            color={colors.primaryDark}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              ...typography.title,
              color: colors.textPrimary,
              textAlign: 'auto',
              writingDirection: 'rtl',
            }}
          >
            إشعارات خدماتك
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={{
              ...typography.caption,
              color: colors.textSecondary,
              textAlign: 'auto',
              writingDirection: 'rtl',
            }}
          >
            {state.message ||
              'اعرف نتيجة المراجعة وملاحظات الإدارة أول ما توصلك.'}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          state.blocked ? 'فتح إعدادات الإشعارات' : 'تفعيل الإشعارات'
        }
        accessibilityState={{ disabled: state.busy, busy: state.busy }}
        disabled={state.busy}
        onPress={state.enable}
        style={{
          minHeight: 48,
          padding: 10,
          borderRadius: 14,
          justifyContent: 'center',
          alignItems: 'center',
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
          {state.busy
            ? 'لحظة…'
            : state.blocked
              ? 'فتح إعدادات الإشعارات'
              : 'تفعيل الإشعارات'}
        </Text>
      </Pressable>
    </View>
  );
}
