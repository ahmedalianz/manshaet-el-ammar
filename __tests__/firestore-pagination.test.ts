import { beforeEach, expect, it, jest } from '@jest/globals';
import type { Firestore } from '@firebase/firestore';
import {
  fetchCategoryProviders,
  fetchPublicProviders,
  fetchProviderTotal,
} from '../src/features/provider/firebaseRepository';
const mockRead =
  jest.fn<
    (q: unknown) => Promise<{ docs: { id: string; data: () => object }[] }>
  >();
const mockCount =
  jest.fn<(q: unknown) => Promise<{ data: () => { count: number } }>>();
jest.mock('../src/features/provider/firebaseMapping', () => ({
  mapProvider: (id: string) => ({ id }),
}));
jest.mock('@firebase/firestore', () => ({
  Timestamp: jest.requireActual<typeof import('@firebase/firestore')>(
    '@firebase/firestore',
  ).Timestamp,
  collection: (_: unknown, path: string) => ({ path }),
  query: (base: unknown, ...constraints: unknown[]) => ({ base, constraints }),
  where: (...args: unknown[]) => ({ where: args }),
  orderBy: (...args: unknown[]) => ({ order: args }),
  documentId: () => '__name__',
  limit: (size: number) => ({ limit: size }),
  startAfter: (...values: unknown[]) => ({
    startAfter: values.length === 1 ? values[0] : values,
  }),
  getDocsFromServer: (q: unknown) => mockRead(q),
  getCountFromServer: (q: unknown) => mockCount(q),
}));
const db = {} as Firestore;
const documents = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `same-date-${i}`,
    data: () => ({ publishedAt: 'same-timestamp' }),
  }));
beforeEach(() => {
  jest.clearAllMocks();
});
it('uses the last document snapshot, including its ID, as the cursor for equal timestamps', async () => {
  const docs = documents(20);
  mockRead.mockResolvedValueOnce({ docs }).mockResolvedValueOnce({
    docs: [{ id: 'older-service', data: () => ({}) }],
  });
  const first = await fetchPublicProviders(db);
  expect(first.nextCursor).toBe(docs[19]);
  const second = await fetchPublicProviders(db, first.nextCursor);
  expect(mockRead.mock.calls[1][0]).toMatchObject({
    constraints: [{ startAfter: docs[19] }, { limit: 20 }],
  });
  expect(second.items.map((item) => item.id)).toEqual(['older-service']);
  expect(second.nextCursor).toBeUndefined();
  expect(mockRead.mock.calls[0][0]).toMatchObject({
    base: {
      constraints: [
        { order: ['ratingAverage', 'desc'] },
        { order: ['ratingCount', 'desc'] },
        { order: ['publishedAt', 'desc'] },
        { order: ['__name__', 'desc'] },
      ],
    },
  });
});
it('keeps the category predicate on every 20-record page and terminates an exact page boundary', async () => {
  const docs = documents(20);
  mockRead.mockResolvedValueOnce({ docs }).mockResolvedValueOnce({ docs: [] });
  const first = await fetchCategoryProviders(db, 'plumbing');
  const last = await fetchCategoryProviders(db, 'plumbing', first.nextCursor);
  expect(mockRead.mock.calls[1][0]).toMatchObject({
    base: {
      constraints: [
        { where: ['categoryId', '==', 'plumbing'] },
        { order: ['ratingAverage', 'desc'] },
        { order: ['ratingCount', 'desc'] },
        { order: ['publishedAt', 'desc'] },
        { order: ['__name__', 'desc'] },
      ],
    },
    constraints: [{ startAfter: docs[19] }, { limit: 20 }],
  });
  expect(last.items).toEqual([]);
  expect(last.nextCursor).toBeUndefined();
});
it('counts the same query without a page limit or cursor', async () => {
  mockCount.mockResolvedValue({ data: () => ({ count: 205 }) });
  expect(await fetchProviderTotal(db, 'plumbing')).toBe(205);
  expect(mockCount.mock.calls[0][0]).toMatchObject({
    constraints: [
      { where: ['categoryId', '==', 'plumbing'] },
      { order: ['ratingAverage', 'desc'] },
        { order: ['ratingCount', 'desc'] },
        { order: ['publishedAt', 'desc'] },
      { order: ['__name__', 'desc'] },
    ],
  });
});

it('loads 64 services across four 20-item pages without duplicate IDs', async () => {
  const docs = documents(64);
  for (let offset = 0; offset < docs.length; offset += 20)
    mockRead.mockResolvedValueOnce({ docs: docs.slice(offset, offset + 20) });
  const ids: string[] = [];
  let cursor: Awaited<ReturnType<typeof fetchPublicProviders>>['nextCursor'];
  do {
    const page = await fetchPublicProviders(db, cursor);
    ids.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor;
  } while (cursor);
  expect(mockRead).toHaveBeenCalledTimes(4);
  expect(ids).toEqual(docs.map((item) => item.id));
  expect(new Set(ids).size).toBe(64);
});

it('resumes a persisted page with timestamp and ID values without a cursor-document read', async () => {
  mockRead.mockResolvedValueOnce({ docs: [] });
  await fetchCategoryProviders(db, 'plumbing', {
    id: 'last-id',
    publishedAt: { seconds: 123, nanoseconds: 456 },
  });
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(mockRead.mock.calls[0][0]).toMatchObject({
    constraints: [
      {
        startAfter: [
          0,
          0,
          expect.objectContaining({ seconds: 123, nanoseconds: 456 }),
          'last-id',
        ],
      },
      { limit: 20 },
    ],
  });
});
