import { useLayoutEffect, useRef } from 'react';
import { AppState, BackHandler, Platform, ToastAndroid } from 'react-native';
import { router, usePathname } from 'expo-router';

/** Last fallback only: focused forms and native modals retain their own Back handling. */
export function AndroidBackBoundary() {
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  const exitPressedAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    currentPath.current = pathname;
    exitPressedAt.current = null;
  }, [pathname]);
  // Register before passive navigation/focus listeners, and never reorder on route changes.
  useLayoutEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (router.canGoBack()) {
          exitPressedAt.current = null;
          return false;
        }
        if (currentPath.current !== '/') {
          exitPressedAt.current = null;
          router.replace('/(tabs)');
          return true;
        }
        const now = Date.now();
        const elapsed =
          exitPressedAt.current === null ? null : now - exitPressedAt.current;
        if (elapsed !== null && elapsed >= 0 && elapsed <= 2000) {
          exitPressedAt.current = null;
          BackHandler.exitApp();
        } else {
          exitPressedAt.current = now;
          ToastAndroid.show('اضغط رجوع مرة تانية للخروج', ToastAndroid.SHORT);
        }
        return true;
      },
    );
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') exitPressedAt.current = null;
    });
    return () => {
      subscription.remove();
      appState.remove();
    };
  }, []);
  return null;
}
