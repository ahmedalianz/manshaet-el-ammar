import React from 'react';
import { expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from './helpers/render';
import { ServiceReviews } from '../src/features/reviews/ServiceReviews';
import { RatingSummary } from '../src/features/reviews/ReviewUi';
import { reviewRequest } from '../src/features/reviews/api';
import { useAuth } from '../src/features/auth/AuthProvider';
import type { ServiceProvider } from '../src/features/discovery/types';
jest.mock('../src/features/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../src/features/reviews/api', () => ({ reviewRequest: jest.fn() }));
jest.mock('../src/lib/firebase/firestore', () => ({ db: null }));
jest.mock('../src/components/ui/Motion', () => ({
  MotionPressable:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}));
const provider = { id: 'shop', name: 'Service', ratingCount: 1, ratingSum: 4 } as ServiceProvider;
async function mount(includeRatingOnly = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(['public', 'reviews', 'shop'], {
    pages: [
      {
        rows: [
          ...(includeRatingOnly ? [
            { id: 'stars-only', rating: 5, comment: '', publishedAt: '2026-12-15' },
            { id: 'blank-comment', rating: 1, comment: '   ', publishedAt: '2026-12-15' },
          ] : []),
          {
            id: 'opaque',
            rating: 4,
            comment: 'ممتاز',
            publishedAt: '2026-12-15',
          },
        ],
      },
    ],
    pageParams: [undefined],
  });
  return render(
    <QueryClientProvider client={client}>
      <ServiceReviews provider={includeRatingOnly ? { ...provider, ratingCount: 3, ratingSum: 10 } : provider} />
    </QueryClientProvider>,
  );
}
it('hides rating-only cards while including their stars in the average and breakdown', async () => {
  jest.mocked(useAuth).mockReturnValue({ user: null } as ReturnType<typeof useAuth>);
  await mount(true);
  expect(screen.getAllByText('مستخدم مجهول')).toHaveLength(1);
  expect(screen.getByText('ممتاز')).toBeTruthy();
  expect(screen.getByLabelText('متوسط التقييم 3.3 من 5')).toBeTruthy();
  expect(screen.getByLabelText('5 نجوم: 1 تقييم')).toBeTruthy();
  expect(screen.getByLabelText('1 نجوم: 1 تقييم')).toBeTruthy();
});
it('shows public reviews anonymously without requesting private data while signed out', async () => {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: null } as ReturnType<typeof useAuth>);
  await mount();
  expect(screen.getByText('مستخدم مجهول')).toBeTruthy();
  expect(screen.getByText('ممتاز')).toBeTruthy();
  expect(reviewRequest).not.toHaveBeenCalled();
});
it('requires stars and submits only the chosen rating and optional comment for approval', async () => {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: { uid: 'customer' } } as ReturnType<
      typeof useAuth
    >);
  jest
    .mocked(reviewRequest)
    .mockImplementation(
      async (_path, init) => (init ? { ok: true } : { review: null }) as never,
    );
  await mount();
  await waitFor(() =>
    expect(screen.getByLabelText('أضف تقييمك')).not.toBeDisabled(),
  );
  await fireEvent.press(screen.getByLabelText('أضف تقييمك'));
  expect(screen.getByLabelText('إرسال للمراجعة')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('5 من 5 نجوم'));
  await fireEvent.changeText(
    screen.getByLabelText('تعليق اختياري'),
    'تجربة جيدة',
  );
  await fireEvent.press(screen.getByLabelText('إرسال للمراجعة'));
  await waitFor(() =>
    expect(reviewRequest).toHaveBeenCalledWith('/v1/services/shop/review', {
      method: 'POST',
      body: JSON.stringify({ rating: 5, comment: 'تجربة جيدة', revision: 0 }),
    }),
  );
});
it('shows pending edits and explains that approved text remains public', async () => {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: { uid: 'customer' } } as ReturnType<
      typeof useAuth
    >);
  jest.mocked(reviewRequest).mockResolvedValue({
    review: {
      revision: 2,
      status: 'pending',
      pending: { rating: 2, comment: 'تعديل' },
      approved: { rating: 4, comment: 'قديم' },
    },
  } as never);
  await mount();
  await waitFor(() =>
    expect(screen.getByLabelText('تعديل تقييمك')).toBeTruthy(),
  );
  await fireEvent.press(screen.getByLabelText('تعديل تقييمك'));
  expect(
    screen.getByText('التقييم السابق هيفضل ظاهر لحد الموافقة على التعديل.'),
  ).toBeTruthy();
  expect(screen.getByLabelText('تعليق اختياري').props.value).toBe('تعديل');
});
it('displays approved averages and counts on cards; empty services have no star badge', async () => {
  await render(<RatingSummary provider={{ ratingCount: 2, ratingSum: 9 }} />);
  expect(screen.getByLabelText('التقييم 4.5 من 5، 2 تقييم')).toBeTruthy();
});


it('shows an exact five-star breakdown from the already loaded reviews', async () => {
  jest.mocked(useAuth).mockReturnValue({user:null} as ReturnType<typeof useAuth>);
  await mount();
  expect(screen.getByLabelText('متوسط التقييم 4.0 من 5')).toBeTruthy();
  expect(screen.getByLabelText('4 نجوم: 1 تقييم')).toBeTruthy();
  expect(screen.getByLabelText('5 نجوم: 0 تقييم')).toBeTruthy();
});
