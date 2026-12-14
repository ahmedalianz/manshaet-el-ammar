import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontFamily } from '../../theme/typography';

// Enable only when previewing stories during development.
export const ALWAYS_SHOW_WHATS_NEW = false;
// Change this ID when publishing a new collection of updates.
const RELEASE_ID = 'laboratories-and-admin-notes-v1';
const SEEN_KEY = `directory.whats-new.${RELEASE_ID}`;

const storyCatalog = [
  {
    enabled: true,
    image: require('../../../assets/images/updates/laboratories.png'),
    description:
      'تصنيف جديد لخدمتكم. الآن يمكنك بسهولة العثور على معامل التحاليل في منشأة العمار، ومعرفة مواقعها وطرق التواصل معها.',
  },
  {
    // Keep this story ready for a later release.
    enabled: false,
    image: require('../../../assets/images/updates/service-photos.png'),
    description:
      'الآن يمكنك إضافة حتى ٣ صور لخدمتك. اعرض خدمتك بشكل أوضح وجذاب من خلال إضافة صور للخدمة أو مكان العمل أو أمثلة على عملك.',
  },
  {
    enabled: true,
    image: require('../../../assets/images/updates/admin-notes.png'),
    description:
      'تابع ملاحظات الإدارة وطوّر خدمتك. استقبل ملاحظات الإدارة على خدمتك بشكل واضح، وحدّث البيانات المطلوبة بسهولة ليتم قبولها ونشرها.',
  },
];
const stories = storyCatalog.filter((story) => story.enabled);

export function WhatsNewStories({ ready }: { ready: boolean }) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(ALWAYS_SHOW_WHATS_NEW);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    if (!ALWAYS_SHOW_WHATS_NEW) {
      void AsyncStorage.getItem(SEEN_KEY)
        .then((seen) => {
          if (active && seen !== 'seen') setVisible(true);
        })
        .catch(() => {
          if (active) setVisible(true);
        });
    }
    return () => {
      active = false;
    };
  }, [ready]);

  function dismiss() {
    setVisible(false);
    // Preview sessions must not consume the eventual once-only experience.
    if (!ALWAYS_SHOW_WHATS_NEW) {
      void AsyncStorage.setItem(SEEN_KEY, 'seen').catch(() => {});
    }
  }

  return (
    <Modal
      visible={ready && visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={dismiss}
      supportedOrientations={['portrait', 'landscape']}
    >
      <View
        style={[
          styles.screen,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          },
        ]}
      >
        <View
          style={styles.progress}
          accessibilityLabel={`التحديث ${index + 1} من ${stories.length}`}
        >
          {stories.map((story, position) => (
            <View
              key={story.description}
              style={[
                styles.segment,
                position <= index && styles.segmentActive,
              ]}
            />
          ))}
        </View>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            onPress={dismiss}
            style={styles.textButton}
          >
            <Text style={styles.secondaryText}>إغلاق</Text>
          </Pressable>
          <Text style={styles.heading}>الجديد في منشأة العمار</Text>
        </View>
        <Image
          source={stories[index].image}
          style={styles.poster}
          contentFit="contain"
          accessibilityLabel={stories[index].description}
          accessible
        />
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              index === stories.length - 1 ? dismiss() : setIndex(index + 1)
            }
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryText}>
              {index === stories.length - 1 ? 'ابدأ الاستخدام' : 'التالي'}
            </Text>
          </Pressable>
          {index > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setIndex(index - 1)}
              style={styles.textButton}
            >
              <Text style={styles.secondaryText}>السابق</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EFF7FD' },
  progress: { flexDirection: 'row-reverse', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#CEDFEB' },
  segmentActive: { backgroundColor: '#0876B0' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  heading: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: '#082F50',
    flexShrink: 1,
    textAlign: 'right',
  },
  textButton: {
    minHeight: 48,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  secondaryText: {
    fontFamily: fontFamily.medium,
    fontSize: 15,
    color: '#0B557E',
  },
  poster: { flex: 1, width: '100%' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  primaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: '#086C9F',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  primaryText: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.75 },
});
