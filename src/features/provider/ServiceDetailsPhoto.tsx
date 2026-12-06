import { useState } from 'react';
import { View, type ImageSourcePropType } from 'react-native';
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
  const [aspectRatio, setAspectRatio] = useState(
    photo && photo.width > 0 && photo.height > 0
      ? photo.width / photo.height
      : 1,
  );
  const [width, setWidth] = useState(0);
  return (
    <View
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
    </View>
  );
}
