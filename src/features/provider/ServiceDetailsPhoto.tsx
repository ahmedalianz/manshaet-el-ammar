import { useState } from 'react';
import {
  Modal,
  Pressable,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from '../../components/ui/Motion';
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
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const close = () => setOpen(false);
  const [aspectRatio, setAspectRatio] = useState(
    photo && photo.width > 0 && photo.height > 0
      ? photo.width / photo.height
      : 1,
  );
  const [width, setWidth] = useState(0);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="عرض الصورة بحجم أكبر"
        accessibilityHint="افتح الصورة كاملة في نافذة أكبر"
        disabled={!photo?.detailUrl && !fallback}
        onPress={() => setOpen(true)}
        testID="service-details-photo-container"
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{
          width: '100%',
          height: width > 0 ? Math.min(width / aspectRatio, 240) : 240,
          overflow: 'hidden',
        }}
      >
        <ApprovedPhoto
          testID="service-details-photo"
          uri={photo?.detailUrl}
          fallback={fallback}
          contentFit="contain"
          accessible={false}
          style={{ width: '100%', height: '100%' }}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0)
              setAspectRatio(source.width / source.height);
          }}
        />
      </Pressable>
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
            <ApprovedPhoto
              testID="service-photo-viewer-image"
              uri={photo?.detailUrl}
              fallback={fallback}
              contentFit="contain"
              accessibilityLabel="صورة الخدمة بحجم أكبر"
              style={{ flex: 1, width: '100%' }}
            />
          </SafeAreaView>
        </Modal>
      ) : null}
    </>
  );
}
