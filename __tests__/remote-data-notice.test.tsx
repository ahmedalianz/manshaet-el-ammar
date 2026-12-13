import { expect, it, jest } from '@jest/globals';
import { render, screen } from './helpers/render';
import { RemoteDataNotice } from '../src/features/provider/RemoteDataNotice';
const mockState = {
  configured: true,
  publicLoading: true,
  publicProviders: [{ cachedAt: '2026-12-13T08:00:00Z' }],
  categories: [],
  refresh: jest.fn(),
};
jest.mock('../src/features/provider/ProviderContext', () => ({
  useProviderState: () => mockState,
}));
it('shows progress before saved-data notices, but retains the notice after an offline fallback settles', async () => {
  const view = await render(<RemoteDataNotice />);
  expect(screen.getByRole('progressbar')).toBeTruthy();
  expect(screen.queryByText(/بيانات محفوظة/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'حدّث البيانات' })).toBeNull();
  mockState.publicLoading = false;
  await view.rerender(<RemoteDataNotice />);
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByText(/بيانات محفوظة/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'حدّث البيانات' })).toBeTruthy();
  mockState.publicProviders = [];
  await view.rerender(<RemoteDataNotice />);
  expect(screen.queryByText(/بيانات محفوظة/)).toBeNull();
});
