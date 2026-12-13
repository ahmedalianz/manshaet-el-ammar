import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from './helpers/render';
import { FeedbackProvider } from '../src/components/ui/Feedback';
import { RequestEditsAction } from '../src/features/admin/RequestEditsAction';
const mockRequestEdits =
  jest.fn<
    (
      target: { requestId: string } | { providerId: string },
      comment: string,
    ) => Promise<void>
  >();
jest.mock('../src/features/provider/ProviderContext', () => ({
  useProviderState: () => ({
    requestEdits: mockRequestEdits,
    adminBusy: false,
  }),
}));
beforeEach(() => {
  mockRequestEdits.mockReset().mockResolvedValue();
});
it('requires a private comment before sending and guards duplicate taps', async () => {
  let finish!: () => void;
  mockRequestEdits.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await render(
    <FeedbackProvider>
      <RequestEditsAction target={{ requestId: 'r1' }} />
    </FeedbackProvider>,
  );
  await fireEvent.press(screen.getByText('طلب تعديل'));
  await fireEvent.press(screen.getByText('إرسال طلب التعديل'));
  expect(mockRequestEdits).not.toHaveBeenCalled();
  await fireEvent.changeText(
    screen.getByLabelText('ملاحظة الإدارة'),
    ' وضّح العنوان ',
  );
  await fireEvent.press(screen.getByText('إرسال طلب التعديل'));
  await fireEvent.press(screen.getByText('بنبعت الملاحظة…'));
  expect(screen.getByText('بنبعت الملاحظة…')).toBeTruthy();
  expect(mockRequestEdits).toHaveBeenCalledTimes(1);
  expect(mockRequestEdits).toHaveBeenCalledWith(
    { requestId: 'r1' },
    'وضّح العنوان',
  );
  await act(async () => {
    finish();
  });
  await waitFor(() =>
    expect(screen.queryByLabelText('ملاحظة الإدارة')).toBeNull(),
  );
});
it('retains the comment after a failed save so it can be retried', async () => {
  mockRequestEdits.mockRejectedValueOnce(new Error('تعذر الحفظ'));
  await render(
    <FeedbackProvider>
      <RequestEditsAction target={{ providerId: 'p1' }} />
    </FeedbackProvider>,
  );
  await fireEvent.press(screen.getByText('طلب تعديل'));
  await fireEvent.changeText(
    screen.getByLabelText('ملاحظة الإدارة'),
    'صحح الرقم',
  );
  await fireEvent.press(screen.getByText('إرسال طلب التعديل'));
  await waitFor(() => expect(screen.getByText('تعذر الحفظ')).toBeTruthy());
  expect(screen.getByLabelText('ملاحظة الإدارة').props.value).toBe('صحح الرقم');
});
