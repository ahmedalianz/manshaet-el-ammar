import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontFamily } from '../../theme/typography';
import { markStorySeen, unseenStoryIds } from './storyHistory';
import { isLegacyAndroidRuntime } from './legacyRuntime';
import { runtimeVersion } from 'expo-updates';
import { requiredStoreVersion } from './requiredStoreRelease';
import { installedNativeBuildVersion } from './nativeBuildVersion';

// Enable only when previewing stories during development.
export const ALWAYS_SHOW_WHATS_NEW = false;

const storyCatalog = [
  {
    id: 'service-photos',
    enabled: true,
    image: require('../../../assets/images/updates/service-photos.webp'),
    description:
      'الآن يمكنك إضافة حتى ٣ صور لخدمتك. اعرض خدمتك بشكل أوضح وجذاب من خلال إضافة صور للخدمة أو مكان العمل أو أمثلة على عملك.',
  },
  {
    id: 'admin-notes',
    enabled: true,
    image: require('../../../assets/images/updates/admin-notes.webp'),
    description:
      'تابع ملاحظات الإدارة وطوّر خدمتك. استقبل ملاحظات الإدارة على خدمتك بشكل واضح، وحدّث البيانات المطلوبة بسهولة ليتم قبولها ونشرها.',
  },
  {
    id: 'service-status',
    enabled: true,
    image: require('../../../assets/images/updates/service-status.webp'),
    description:
      'تابع حالة خدماتك أولًا بأول. استقبل إشعارات فورية عند قبول خدمتك أو رفضها أو طلب تعديل عليها، حتى تبقى دائمًا على اطلاع.',
  },
  {
    id: 'photography-and-lawyers',
    enabled: true,
    image: require('../../../assets/images/updates/photography-and-lawyers.webp'),
    description:
      'خدمات جديدة في التطبيق. أصبح الآن بإمكانك الوصول إلى خدمات قانونية وإدارية مثل المحاماة والضرائب والجوازات، بالإضافة إلى خدمات المناسبات والتصوير.',
  },
  {
    id: 'private-ratings',
    enabled: true,
    image: require('../../../assets/images/updates/private-ratings.webp'),
    description:
      'الآن يمكنك تقييم الخدمات بكل حرية وخصوصية. شارك رأيك في الخدمات التي حصلت عليها وساعد الآخرين في اختيار الأفضل دون ظهور اسمك أو أي بيانات شخصية.',
  },
];
const enabledStories = storyCatalog.filter((story) => story.enabled);

export function WhatsNewStories({ ready: requestedReady }: { ready: boolean }) {
  const ready =
    requestedReady &&
    !isLegacyAndroidRuntime() &&
    !(
      Platform.OS === 'android' &&
      requiredStoreVersion(runtimeVersion, installedNativeBuildVersion())
    );
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(ALWAYS_SHOW_WHATS_NEW);
  const [stories, setStories] = useState(
    ALWAYS_SHOW_WHATS_NEW ? enabledStories : [],
  );
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    if (!ALWAYS_SHOW_WHATS_NEW) {
      void unseenStoryIds(enabledStories.map((story) => story.id))
        .then((ids) => {
          if (!active) return;
          const unseen = enabledStories.filter((story) =>
            ids.includes(story.id),
          );
          setStories(unseen);
          setVisible(unseen.length > 0);
        })
        .catch(() => {
          if (active) {
            setStories(enabledStories);
            setVisible(true);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [ready]);

  function rememberCurrentStory() {
    // Preview sessions must not consume the eventual once-only experience.
    if (!ALWAYS_SHOW_WHATS_NEW) {
      void markStorySeen(stories[index].id).catch(() => {});
    }
  }

  function dismiss() {
    rememberCurrentStory();
    setVisible(false);
  }

  if (!stories[index]) return null;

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
              key={story.id}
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
            onPress={() => {
              if (index === stories.length - 1) dismiss();
              else {
                rememberCurrentStory();
                setIndex(index + 1);
              }
            }}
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
              onPress={() => {
                rememberCurrentStory();
                setIndex(index - 1);
              }}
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
