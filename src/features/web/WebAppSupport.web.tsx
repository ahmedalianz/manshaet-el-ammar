import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';

export function WebAppSupport() {
  const { colors, resolved } = useAppTheme();
  const [showInstall, setShowInstall] = useState(() => {
    if (typeof window === 'undefined') return false;
    const installed =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem('pwa.install.dismissed') === '1';
    } catch {}
    return (
      !installed && /iPad|iPhone|iPod/.test(navigator.userAgent) && !dismissed
    );
  });
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine,
  );
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    document.documentElement.style.colorScheme = resolved;
    document.body.style.backgroundColor = colors.background;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', colors.background);
  }, [colors.background, resolved]);
  if (!showInstall && online) return null;
  return (
    <View
      style={{ padding: 12, gap: 8, backgroundColor: colors.surfaceContainer }}
    >
      {!online ? (
        <Text
          accessibilityRole="alert"
          style={{ ...typography.caption, color: colors.textPrimary }}
        >
          مفيش اتصال بالإنترنت. تقدر ترجع تكمل لما الاتصال يرجع.
        </Text>
      ) : null}
      {showInstall ? (
        <>
          <Text style={{ ...typography.caption, color: colors.textPrimary }}>
            ضيف الدليل لشاشة الآيفون: افتحه في Safari، دوس مشاركة، وبعدها «إضافة
            إلى الشاشة الرئيسية».
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="إخفاء تعليمات تثبيت التطبيق"
            onPress={() => {
              setShowInstall(false);
              try {
                sessionStorage.setItem('pwa.install.dismissed', '1');
              } catch {}
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ ...typography.label, color: colors.primary }}>
              تمام
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
