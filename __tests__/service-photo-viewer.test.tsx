import { expect, it } from '@jest/globals';
import { fireEvent, render, screen } from './helpers/render';
import { ServiceDetailsPhoto } from '../src/features/provider/ServiceDetailsPhoto';
const photo = {
  version: 'v1',
  width: 1200,
  height: 1800,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  detailUrl: 'https://example.com/photo.jpg',
};
it('opens a full-sized, uncropped photo and closes with the visible close button', async () => {
  await render(<ServiceDetailsPhoto photo={photo} />);
  expect(screen.queryByTestId('service-photo-viewer')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'عرض الصورة بحجم أكبر' }),
  );
  expect(
    screen.getByTestId('service-photo-viewer-image').props.contentFit,
  ).toBe('contain');
  expect(
    screen.getByTestId('service-photo-viewer-image').props.source[0].uri,
  ).toBe(photo.detailUrl);
  await fireEvent.press(screen.getByRole('button', { name: 'إغلاق الصورة' }));
  expect(screen.queryByTestId('service-photo-viewer')).toBeNull();
});
it('handles Android back and supports the category fallback image', async () => {
  await render(<ServiceDetailsPhoto fallback={123} />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'عرض الصورة بحجم أكبر' }),
  );
  expect(screen.getByTestId('service-photo-viewer-image').props.source).toEqual(
    screen.getByTestId('service-details-photo', { includeHiddenElements: true })
      .props.source,
  );
  await fireEvent(screen.getByTestId('service-photo-viewer-modal'), 'requestClose');
  expect(screen.queryByTestId('service-photo-viewer')).toBeNull();
});
