import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { render, screen, fireEvent, within } from './helpers/render';
import { router } from 'expo-router';
import { FeedbackProvider } from '../src/components/ui/Feedback';
import {
  ProviderReplyThread,
  ProviderReplyPreview,
} from '../src/features/admin/ProviderReply';
import AdminScreen from '../src/app/admin';
import RequestScreen from '../src/app/admin/request/[id]';
import { initialMockState } from './fixtures/moderation';
import { categories } from '../src/features/discovery/data/categories';
import type { ServiceRequest } from '../src/features/provider/types';
let mockState: Record<string, unknown>;
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: 'request-reply' }),
}));
jest.mock('../src/features/provider/ProviderContext', () => ({
  useProviderState: () => mockState,
}));
jest.mock('../src/features/claims/useServiceClaims', () => ({
  useAdminClaims: () => ({ claims: [] }),
}));
jest.mock('../src/features/admin/ServiceOwner', () => ({
  ServiceOwner: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}));
let reply: ServiceRequest;
beforeEach(() => {
  jest.clearAllMocks();
  const state = initialMockState();
  const original = state.requests.find(
    (request) => request.status === 'pending',
  )!;
  reply = {
    ...original,
    id: 'request-reply',
    adminNote: 'وضح عنوان المكان بالتفصيل',
    providerReply: 'العنوان صحيح بجوار المسجد',
    proposedData: {
      ...original.proposedData,
      name: 'خدمة معها رد',
      serviceTitle: 'خدمة فيها رد',
    },
  };
  mockState = {
    ...state,
    categories,
    userId: 'demo-admin',
    role: 'admin',
    configured: true,
    initializing: false,
    adminLoading: false,
    privateRefreshing: false,
    adminBusy: false,
    refresh: jest.fn(),
    pendingRequests: [
      ...state.requests.filter((request) => request.status === 'pending'),
      reply,
    ],
    requests: [...state.requests, reply],
  };
});
it('shows a highlighted response preview and filters out requests without replies', async () => {
  await render(
    <FeedbackProvider>
      <AdminScreen />
    </FeedbackProvider>,
  );
  const card = screen.getByRole('button', {
    name: 'مراجعة رد صاحب الخدمة على خدمة معها رد',
  });
  expect(within(card).getByText('العنوان صحيح بجوار المسجد')).toBeTruthy();
  expect(within(card).getByText('رد بدون تعديل البيانات')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('ردود أصحاب الخدمات فقط'));
  expect(screen.getByLabelText('ردود أصحاب الخدمات فقط')).toBeSelected();
  expect(
    screen.queryByRole('button', { name: 'مراجعة خدمة تجريبية قيد المراجعة' }),
  ).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'مراجعة رد صاحب الخدمة على خدمة معها رد',
    }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/admin/request/[id]',
    params: { id: 'request-reply' },
  });
});
it('groups the original note and full reply together on request details', async () => {
  await render(
    <FeedbackProvider>
      <RequestScreen />
    </FeedbackProvider>,
  );
  const thread = within(screen.getByTestId('provider-reply-thread'));
  expect(thread.getByText('ملاحظة الإدارة الأصلية')).toBeTruthy();
  expect(thread.getByText('وضح عنوان المكان بالتفصيل')).toBeTruthy();
  expect(thread.getByText('رد صاحب الخدمة')).toBeTruthy();
  expect(thread.getByText('العنوان صحيح بجوار المسجد')).toBeTruthy();
  expect(thread.getByText('رد بدون تعديل البيانات')).toBeTruthy();
});
it('does not invent an admin note when an older reply lacks it', async () => {
  await render(
    <ProviderReplyThread request={{ ...reply, adminNote: undefined }} />,
  );
  expect(screen.getByText('ملاحظة الإدارة الأصلية غير متاحة.')).toBeTruthy();
  expect(screen.getByText('العنوان صحيح بجوار المسجد')).toBeTruthy();
});
it('does not add reply panels to normal requests', async () => {
  await render(
    <>
      <ProviderReplyPreview reply="" />
      <ProviderReplyThread request={{ ...reply, providerReply: undefined }} />
    </>,
  );
  expect(screen.queryByText('رد من صاحب الخدمة')).toBeNull();
  expect(screen.queryByTestId('provider-reply-thread')).toBeNull();
});
