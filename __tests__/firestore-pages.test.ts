import { beforeEach, expect, it, jest } from '@jest/globals';
import { getDocsFromServer, query, type Query } from '@firebase/firestore';
import { readAllQueryPages } from '../src/lib/firestorePages';

jest.mock('@firebase/firestore', () => ({
  query: jest.fn((...constraints: unknown[]) => constraints),
  limit: (count: number) => ({ limit: count }),
  startAfter: (cursor: unknown) => ({ after: cursor }),
  getDocsFromServer: jest.fn(),
}));

const read = jest.mocked(getDocsFromServer);
const base = {} as Query;

beforeEach(() => {
  read.mockReset();
});

it('reads beyond 100 records, including an older open report after closed reports', async () => {
  const closed = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    status: 'closed',
  }));
  const open = { id: 'older-open', status: 'open' };
  read
    .mockResolvedValueOnce({ docs: closed } as never)
    .mockResolvedValueOnce({ docs: [open] } as never);
  const result = await readAllQueryPages(base);
  expect(result.docs).toEqual([...closed, open]);
  expect(jest.mocked(query).mock.calls.at(-1)).toEqual([
    base,
    { limit: 100 },
    { after: closed[99] },
  ]);
});

it('deduplicates records moved between pages', async () => {
  const page = Array.from({ length: 100 }, (_, i) => ({ id: String(i) }));
  read
    .mockResolvedValueOnce({ docs: page } as never)
    .mockResolvedValueOnce({ docs: [page[0]] } as never);
  expect((await readAllQueryPages(base)).docs).toHaveLength(100);
});

it('does not return a misleading partial queue when a later page fails', async () => {
  read
    .mockResolvedValueOnce({
      docs: Array.from({ length: 100 }, (_, i) => ({ id: String(i) })),
    } as never)
    .mockRejectedValueOnce(new Error('offline'));
  await expect(readAllQueryPages(base)).rejects.toThrow('offline');
});

it('reads an empty final page when the total is exactly 100', async () => {
  const page = Array.from({ length: 100 }, (_, i) => ({ id: String(i) }));
  read
    .mockResolvedValueOnce({ docs: page } as never)
    .mockResolvedValueOnce({ docs: [] } as never);
  expect((await readAllQueryPages(base)).docs).toHaveLength(100);
  expect(read).toHaveBeenCalledTimes(2);
});
