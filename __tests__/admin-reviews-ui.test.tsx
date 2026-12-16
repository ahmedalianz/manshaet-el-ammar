import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from './helpers/render';
import {
  AdminReviewCard,
  AdminReviewDialog,
} from '../src/features/admin/AdminReviewCard';
import { reviewRequest } from '../src/features/reviews/api';
import type { Review } from '../src/features/reviews/ServiceReviews';

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('../src/features/reviews/api', () => ({ reviewRequest: jest.fn() }));
const review: Review = {
  id: 'review-1',
  serviceId: 'service-1',
  serviceName: 'عيادة الأسنان',
  authorId: 'private-uid',
  authorName: 'أحمد',
  authorEmail: 'private@example.com',
  revision: 2,
  status: 'pending',
  reason: '',
  updatedAt: '2026-12-16T08:00:00Z',
  pending: { rating: 4, comment: 'خدمة ممتازة' },
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(reviewRequest).mockResolvedValue({ ok: true });
});
it('shows a compact queue card without raw private identifiers', async () => {
  const open = jest.fn();
  await render(<AdminReviewCard review={review} onOpen={open} />);
  expect(screen.getByText('عيادة الأسنان')).toBeTruthy();
  expect(screen.getByLabelText('4 من 5 نجوم')).toBeTruthy();
  expect(screen.queryByText(/private@example/)).toBeNull();
  expect(screen.queryByLabelText('سبب القرار')).toBeNull();
  await fireEvent.press(screen.getByLabelText('مراجعة تقييم عيادة الأسنان'));
  expect(open).toHaveBeenCalledTimes(1);
});
it('expands private author information only when requested', async () => {
  await render(
    <AdminReviewDialog
      review={review}
      onClose={jest.fn()}
      onDone={async () => {}}
    />,
  );
  expect(screen.queryByText(/private@example/)).toBeNull();
  await fireEvent.press(screen.getByLabelText('بيانات الكاتب الخاصة'));
  expect(screen.getByText(/private@example/)).toBeTruthy();
  expect(screen.getByText(/private-uid/)).toBeTruthy();
});
it('approves the current revision without requiring a rejection reason', async () => {
  const done = jest.fn<() => Promise<void>>().mockResolvedValue();
  await render(
    <AdminReviewDialog review={review} onClose={jest.fn()} onDone={done} />,
  );
  expect(screen.queryByLabelText('سبب القرار')).toBeNull();
  await fireEvent.press(screen.getByLabelText('الموافقة والنشر'));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(reviewRequest).toHaveBeenCalledWith('/v1/reviews/review-1', {
    method: 'POST',
    body: JSON.stringify({ decision: 'approve', revision: 2, reason: '' }),
  });
});
it('requires a reason only after selecting rejection and trims it before saving', async () => {
  await render(
    <AdminReviewDialog
      review={review}
      onClose={jest.fn()}
      onDone={async () => {}}
    />,
  );
  await fireEvent.press(screen.getByLabelText('رفض التقييم'));
  expect(screen.getByLabelText('تأكيد الرفض')).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText('سبب القرار'),
    '  تعليق غير مناسب  ',
  );
  await fireEvent.press(screen.getByLabelText('تأكيد الرفض'));
  await waitFor(() =>
    expect(reviewRequest).toHaveBeenCalledWith('/v1/reviews/review-1', {
      method: 'POST',
      body: JSON.stringify({
        decision: 'reject',
        revision: 2,
        reason: 'تعليق غير مناسب',
      }),
    }),
  );
});
it('keeps rating-only reviews visible for admin moderation', async () => {
  await render(
    <AdminReviewCard
      review={{ ...review, pending: { rating: 5, comment: '' } }}
      onOpen={jest.fn()}
    />,
  );
  expect(screen.getByText('تقييم بالنجوم فقط')).toBeTruthy();
  expect(screen.getByLabelText('5 من 5 نجوم')).toBeTruthy();
});
it('shows the previously published version of an edit and requires a reason for removal', async () => {
  await render(
    <AdminReviewDialog
      review={{ ...review, approved: { rating: 3, comment: 'التعليق السابق' } }}
      onClose={jest.fn()}
      onDone={async () => {}}
    />,
  );
  expect(screen.getByText('التعليق السابق')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('إزالة التقييم المنشور'));
  expect(screen.getByLabelText('تأكيد الإزالة')).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText('سبب القرار'),
    'تقييم مخالف',
  );
  await fireEvent.press(screen.getByLabelText('تأكيد الإزالة'));
  await waitFor(() =>
    expect(reviewRequest).toHaveBeenCalledWith('/v1/reviews/review-1', {
      method: 'POST',
      body: JSON.stringify({
        decision: 'remove',
        revision: 2,
        reason: 'تقييم مخالف',
      }),
    }),
  );
});
it('retries refresh without resubmitting an already saved decision', async () => {
  const done = jest
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue();
  await render(
    <AdminReviewDialog review={review} onClose={jest.fn()} onDone={done} />,
  );
  await fireEvent.press(screen.getByLabelText('الموافقة والنشر'));
  await waitFor(() =>
    expect(screen.getByLabelText('تحديث القائمة')).toBeTruthy(),
  );
  await fireEvent.press(screen.getByLabelText('تحديث القائمة'));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(2));
  expect(reviewRequest).toHaveBeenCalledTimes(1);
});
it('blocks duplicate decisions and closing while the request is in flight', async () => {
  let resolve!: (value: { ok: boolean }) => void;
  jest.mocked(reviewRequest).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }) as never,
  );
  const close = jest.fn();
  const done = jest.fn<() => Promise<void>>().mockResolvedValue();
  await render(
    <AdminReviewDialog review={review} onClose={close} onDone={done} />,
  );
  await fireEvent.press(screen.getByLabelText('الموافقة والنشر'));
  expect(screen.getByLabelText('إغلاق')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('الموافقة والنشر'));
  expect(reviewRequest).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  await act(async () => {
    resolve({ ok: true });
  });
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
});
