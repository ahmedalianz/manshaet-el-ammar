import { useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppUpdatesWatcher } from './AppUpdatesWatcher';
import { PLAY_STORE_URL } from './storeUpdatePolicy';

/** Update-only entry used exclusively for verified, obsolete production runtimes. */
export function MandatoryStoreUpdateApp() {
  const [error, setError] = useState(false);
  return (
    <View style={styles.background}>
      <AppUpdatesWatcher />
      <Modal testID="mandatory-store-update-modal" visible transparent animationType="none" onRequestClose={() => {}}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.card}>
            <ScrollView contentContainerStyle={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>
                تحديث التطبيق
              </Text>
              <Text style={styles.body}>
                نسخة جديدة من التطبيق متاحة. حدّث من Google Play عشان تكمّل
                استخدام التطبيق.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="حدّث الآن"
                style={styles.button}
                onPress={() => {
                  setError(false);
                  void Linking.openURL(PLAY_STORE_URL).catch(() =>
                    setError(true),
                  );
                }}
              >
                <Text style={styles.buttonText}>حدّث الآن</Text>
              </Pressable>
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  تعذر فتح المتجر. حاول تاني.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#F4F7FA' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(5,22,35,0.65)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '85%',
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  content: { padding: 24, gap: 20 },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1C4260',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  body: {
    fontSize: 17,
    lineHeight: 29,
    color: '#465A69',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  button: {
    minHeight: 54,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#28577A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  error: {
    fontSize: 15,
    color: '#BA1A1A',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
