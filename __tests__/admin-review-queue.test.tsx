import React, { type ReactNode } from 'react';
import { expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from './helpers/render';
import ReviewsPage from '../src/app/admin/reviews';
import { getDocs } from '@firebase/firestore';
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('../src/features/admin/AdminUi', () => ({
  AdminGuard: ({ children }: { children: ReactNode }) => children,
  AdminPage: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../src/lib/firebase/firestore', () => ({ db: null }));
jest.mock('@firebase/firestore', () => ({ getDocs: jest.fn() }));
it('switches between cached status queues without additional identity or count reads', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  for (const status of ['pending', 'approved', 'rejected']) {
    client.setQueryData(['admin', 'reviews', status], {
      pages: [
        {
          rows:
            status === 'rejected'
              ? []
              : [
                  {
                    id: status,
                    status,
                    revision: 1,
                    serviceName:
                      status === 'pending' ? 'خدمة للمراجعة' : 'خدمة منشورة',
                    serviceId: 'service',
                    authorId: 'uid',
                    authorName: 'كاتب',
                    authorEmail: 'private@example.com',
                    reason: '',
                    pending: { rating: 4, comment: 'تعليق التقييم' },
                  },
                ],
        },
      ],
      pageParams: [undefined],
    });
  }
  await render(
    <QueryClientProvider client={client}>
      <ReviewsPage />
    </QueryClientProvider>,
  );
  expect(screen.getByText('خدمة للمراجعة')).toBeTruthy();
  expect(screen.getByLabelText('قيد المراجعة')).toBeSelected();
  await fireEvent.press(screen.getByLabelText('المنشورة'));
  expect(screen.getByText('خدمة منشورة')).toBeTruthy();
  expect(screen.queryByText('خدمة للمراجعة')).toBeNull();
  await fireEvent.press(screen.getByLabelText('المرفوضة'));
  expect(screen.getByText('لا توجد تقييمات هنا')).toBeTruthy();
  expect(getDocs).not.toHaveBeenCalled();
});
