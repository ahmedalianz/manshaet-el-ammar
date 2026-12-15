import React from 'react';
import { expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from './helpers/render';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, darkColors } from '../src/theme/colors';
import { THEME_STORAGE_KEY } from '../src/theme/ThemeProvider';
import { ServiceDetailsPhoto } from '../src/features/provider/ServiceDetailsPhoto';
import type { PlacePhoto } from '../src/features/discovery/types';

jest.mock('../src/components/ui/Motion', () => ({
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}));
jest.mock('../src/features/photos/ApprovedPhoto', () => ({
  ApprovedPhoto: (props: Record<string, unknown>) => {
    const { View } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return jest
      .requireActual<typeof import('react')>('react')
      .createElement(View, props);
  },
}));

const makePhoto = (id: number): PlacePhoto => ({
  version: `v${id}`,
  thumbnailUrl: `https://example.com/${id}-thumb.jpg`,
  detailUrl: `https://example.com/${id}.jpg`,
  width: 1200,
  height: 900,
});

it('selects thumbnails, pages both ways and closes the full-screen gallery', async () => {
  await render(
    <ServiceDetailsPhoto
      photo={{
        ...makePhoto(1),
        gallery: [makePhoto(2), makePhoto(3)],
      }}
    />,
  );
  await fireEvent(
    screen.getByTestId('service-details-photo-container'),
    'layout',
    { nativeEvent: { layout: { width: 400 } } },
  );
  expect(screen.getByTestId('service-details-photo-container')).toHaveStyle({
    height: 200,
  });
  await fireEvent.press(screen.getByTestId('service-photo-thumbnail-1'));
  expect(screen.getByTestId('service-details-photo').props.uri).toBe(
    makePhoto(2).detailUrl,
  );
  await fireEvent.press(screen.getByTestId('service-details-photo-container'));
  await fireEvent(
    screen.getByTestId('service-photo-viewer-viewport'),
    'layout',
    { nativeEvent: { layout: { width: 400, height: 600 } } },
  );
  expect(screen.getByTestId('service-photo-viewer-pager')).toHaveStyle({
    direction: 'ltr',
  });
  expect(
    screen.getByTestId('service-photo-viewer-pager').props.contentContainerStyle
      .direction,
  ).toBe('ltr');
  expect(screen.getByTestId('service-photo-viewer-image').props.uri).toBe(
    makePhoto(2).detailUrl,
  );
  await fireEvent.press(screen.getByLabelText('الصورة التالية'));
  expect(screen.getByTestId('service-photo-viewer-image').props.uri).toBe(
    makePhoto(3).detailUrl,
  );
  await fireEvent.press(screen.getByLabelText('الصورة السابقة'));
  expect(screen.getByTestId('service-photo-viewer-image').props.uri).toBe(
    makePhoto(2).detailUrl,
  );
  await fireEvent(
    screen.getByTestId('service-photo-viewer-pager'),
    'momentumScrollEnd',
    { nativeEvent: { contentOffset: { x: 800 } } },
  );
  expect(screen.getByTestId('service-photo-viewer-image').props.uri).toBe(
    makePhoto(3).detailUrl,
  );
  expect(screen.getByTestId('service-photo-viewer-image-0').props.uri).toBe(
    makePhoto(1).thumbnailUrl,
  );
  await fireEvent.press(screen.getByLabelText('إغلاق الصورة'));
  expect(screen.queryByTestId('service-photo-viewer-modal')).toBeNull();
});

it('keeps legacy single-photo contain sizing and closes with the platform back action', async () => {
  await render(<ServiceDetailsPhoto photo={makePhoto(1)} />);
  expect(screen.queryByTestId('service-photo-thumbnail-0')).toBeNull();
  await fireEvent.press(screen.getByTestId('service-details-photo-container'));
  expect(
    screen.getByTestId('service-photo-viewer-image').props.contentFit,
  ).toBe('contain');
  await fireEvent(
    screen.getByTestId('service-photo-viewer-modal'),
    'requestClose',
  );
  expect(screen.queryByTestId('service-photo-viewer-modal')).toBeNull();
});

it.each([
  ['light', colors],
  ['dark', darkColors],
] as const)(
  'uses %s palette for the counter and thumbnail selection',
  async (mode, palette) => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
    await render(
      <ServiceDetailsPhoto
        photo={{ ...makePhoto(1), gallery: [makePhoto(2)] }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('service-photo-counter')).toHaveStyle({
        color: palette.textPrimary,
      }),
    );
    expect(screen.getByTestId('service-photo-thumbnail-0')).toHaveStyle({
      borderColor: palette.primary,
    });
    expect(screen.getByTestId('service-photo-thumbnail-1')).toHaveStyle({
      borderColor: palette.border,
    });
    await AsyncStorage.removeItem(THEME_STORAGE_KEY);
  },
);
