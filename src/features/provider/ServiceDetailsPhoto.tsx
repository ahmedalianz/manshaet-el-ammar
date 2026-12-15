import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from '../../components/ui/Motion';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';
import { ApprovedPhoto } from '../photos/ApprovedPhoto';
import type { PlacePhoto } from '../discovery/types';

/** Keep the full artwork visible without letting tall images dominate the page. */
export function ServiceDetailsPhoto({
  photo,
  fallback,
}: {
  photo?: PlacePhoto;
  fallback?: ImageSourcePropType;
}) {
  const { colors } = useAppTheme();
  const photos = photo ? [photo, ...(photo.gallery ?? []).slice(0, 2)] : [];
  const [active, setActive] = useState(0);
  const selectedIndex = Math.min(active, Math.max(photos.length - 1, 0));
  const selected = photos[selectedIndex];
  const [open, setOpen] = useState(false);
  const [viewerWidth, setViewerWidth] = useState(0);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (open && viewerWidth > 0)
      pager.current?.scrollTo({
        x: selectedIndex * viewerWidth,
        animated: false,
      });
  }, [open, selectedIndex, viewerWidth]);
  const reduced = useReducedMotion();
  const close = () => setOpen(false);
  const [loadedRatio, setLoadedRatio] = useState<{
    uri?: string;
    ratio: number;
  }>();
  const aspectRatio =
    loadedRatio?.uri === selected?.detailUrl && loadedRatio
      ? loadedRatio.ratio
      : selected && selected.width > 0 && selected.height > 0
        ? selected.width / selected.height
        : 1;
  const [width, setWidth] = useState(0);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="عرض الصورة بحجم أكبر"
        accessibilityHint="افتح الصورة كاملة في نافذة أكبر"
        disabled={!selected?.detailUrl && !fallback}
        onPress={() => setOpen(true)}
        testID="service-details-photo-container"
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{
          width: '100%',
          height:
            width > 0
              ? Math.min(width / aspectRatio, photos.length > 1 ? 200 : 240)
              : photos.length > 1
                ? 200
                : 240,
          overflow: 'hidden',
        }}
      >
        <ApprovedPhoto
          testID="service-details-photo"
          uri={selected?.detailUrl}
          fallback={fallback}
          contentFit="contain"
          accessible={false}
          style={{ width: '100%', height: '100%' }}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0)
              setLoadedRatio({
                uri: selected?.detailUrl,
                ratio: source.width / source.height,
              });
          }}
        />
      </Pressable>
      {photos.length > 1 ? (
        <View
          style={{
            paddingVertical: 8,
            paddingHorizontal: 12,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Text
            testID="service-photo-counter"
            accessibilityLiveRegion="polite"
            style={{ ...typography.label, color: colors.textPrimary }}
          >
            {selectedIndex + 1} / {photos.length}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {photos.map((item, index) => (
              <Pressable
                key={`${item.detailUrl}-${index}`}
                testID={`service-photo-thumbnail-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`عرض الصورة ${index + 1} من ${photos.length}`}
                accessibilityState={{ selected: index === selectedIndex }}
                onPress={() => setActive(index)}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 8,
                  overflow: 'hidden',
                  borderWidth: 2,
                  borderColor:
                    index === selectedIndex ? colors.primary : colors.border,
                }}
              >
                <ApprovedPhoto
                  uri={item.thumbnailUrl}
                  contentFit="cover"
                  accessible={false}
                  style={{ width: '100%', height: '100%' }}
                />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {open ? (
        <Modal
          testID="service-photo-viewer-modal"
          visible
          onRequestClose={close}
          animationType={reduced ? 'none' : 'fade'}
          supportedOrientations={['portrait', 'landscape']}
        >
          <SafeAreaView
            testID="service-photo-viewer"
            accessibilityViewIsModal
            onAccessibilityEscape={close}
            style={{ flex: 1, backgroundColor: '#101318' }}
          >
            <View style={{ alignItems: 'flex-end', padding: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="إغلاق الصورة"
                onPress={close}
                style={{
                  minWidth: 48,
                  minHeight: 48,
                  paddingHorizontal: 18,
                  borderRadius: 24,
                  backgroundColor: '#252D38',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ ...typography.label, color: '#FFFFFF' }}>
                  إغلاق
                </Text>
              </Pressable>
            </View>
            <View
              testID="service-photo-viewer-viewport"
              style={{ flex: 1 }}
              onLayout={({ nativeEvent }) =>
                setViewerWidth(nativeEvent.layout.width)
              }
            >
              {photos.length <= 1 ? (
                <ApprovedPhoto
                  testID="service-photo-viewer-image"
                  uri={selected?.detailUrl}
                  fallback={fallback}
                  contentFit="contain"
                  accessibilityLabel="صورة الخدمة بحجم أكبر"
                  style={{ flex: 1, width: '100%' }}
                />
              ) : viewerWidth > 0 ? (
                <ScrollView
                  ref={pager}
                  testID="service-photo-viewer-pager"
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  style={{ flex: 1, direction: 'ltr' }}
                  contentContainerStyle={{
                    flexDirection: 'row',
                    direction: 'ltr',
                  }}
                  contentOffset={{ x: selectedIndex * viewerWidth, y: 0 }}
                  onMomentumScrollEnd={({ nativeEvent }) =>
                    setActive(
                      Math.max(
                        0,
                        Math.min(
                          photos.length - 1,
                          Math.round(nativeEvent.contentOffset.x / viewerWidth),
                        ),
                      ),
                    )
                  }
                >
                  {photos.map((item, index) => (
                    <View
                      key={`${item.detailUrl}-${index}`}
                      style={{ width: viewerWidth, height: '100%' }}
                    >
                      <ApprovedPhoto
                        testID={
                          index === selectedIndex
                            ? 'service-photo-viewer-image'
                            : `service-photo-viewer-image-${index}`
                        }
                        uri={
                          index === selectedIndex
                            ? item.detailUrl
                            : item.thumbnailUrl
                        }
                        fallback={{ uri: item.thumbnailUrl }}
                        contentFit="contain"
                        accessibilityLabel={`صورة الخدمة ${index + 1} من ${photos.length}`}
                        accessible={index === selectedIndex}
                        style={{ flex: 1, width: '100%' }}
                      />
                    </View>
                  ))}
                </ScrollView>
              ) : null}
            </View>
            {photos.length > 1 ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="الصورة السابقة"
                  accessibilityState={{ disabled: selectedIndex === 0 }}
                  disabled={selectedIndex === 0}
                  onPress={() => setActive(selectedIndex - 1)}
                  style={{
                    minHeight: 48,
                    minWidth: 64,
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      ...typography.label,
                      color: selectedIndex === 0 ? '#8A919B' : '#FFFFFF',
                    }}
                  >
                    السابقة
                  </Text>
                </Pressable>
                <Text
                  accessibilityLiveRegion="polite"
                  style={{ ...typography.label, color: '#FFFFFF' }}
                >
                  {selectedIndex + 1} / {photos.length}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="الصورة التالية"
                  accessibilityState={{
                    disabled: selectedIndex === photos.length - 1,
                  }}
                  disabled={selectedIndex === photos.length - 1}
                  onPress={() => setActive(selectedIndex + 1)}
                  style={{
                    minHeight: 48,
                    minWidth: 64,
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      ...typography.label,
                      color:
                        selectedIndex === photos.length - 1
                          ? '#8A919B'
                          : '#FFFFFF',
                    }}
                  >
                    التالية
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </SafeAreaView>
        </Modal>
      ) : null}
    </>
  );
}
