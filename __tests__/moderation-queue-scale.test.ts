import { beforeEach, expect, it, jest } from '@jest/globals';
import type { Firestore } from '@firebase/firestore';
import { fetchModeration } from '../src/features/provider/firebaseAdminRepository';
import { fetchAdminServiceClaims } from '../src/features/claims/claimsRepository';
import { fetchSupportRequests } from '../src/features/support/requests';

type Row = { id: string; data: () => Record<string, unknown> };
const mockRows = new Map<string, Row[]>();
jest.mock('@firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ name, constraints: [] }),
  query: (
    base: { name: string; constraints: unknown[] },
    ...constraints: unknown[]
  ) => ({
    ...base,
    constraints: [...base.constraints, ...constraints],
  }),
  where: (field: string, _op: string, value: unknown) => ({ field, value }),
  orderBy: () => ({}),
  limit: (count: number) => ({ count }),
  startAfter: (row: Row) => ({ cursor: row }),
  getDocsFromServer: async ({
    name,
    constraints,
  }: {
    name: string;
    constraints: {
      field?: string;
      value?: unknown;
      count?: number;
      cursor?: Row;
    }[];
  }) => {
    let rows = mockRows.get(name) ?? [];
    for (const c of constraints)
      if (c.field) rows = rows.filter((r) => r.data()[c.field!] === c.value);
    const cursor = constraints.find((c) => c.cursor)?.cursor;
    const start = cursor ? rows.findIndex((r) => r.id === cursor.id) + 1 : 0;
    const count = constraints.find((c) => c.count)?.count ?? rows.length;
    return { docs: rows.slice(start, start + count) };
  },
}));
jest.mock('../src/features/provider/firebaseMapping', () => ({
  mapRequest: (id: string, data: object) => ({ id, ...data }),
  mapOwnedProvider: (id: string) => ({ id }),
  mapArchivedProvider: (id: string) => ({ id }),
  mapServiceClaim: (id: string, data: object) => ({ id, ...data }),
  timestampISO: (value: unknown) => value,
}));
const db = {} as Firestore;
function seed(name: string, count: number, data: Record<string, unknown>) {
  mockRows.set(
    name,
    Array.from({ length: count }, (_, i) => ({
      id: `${name}-${i}`,
      data: () => data,
    })),
  );
}
beforeEach(() => mockRows.clear());

it('includes all service, archive and pending queues and an old open report beyond 100 closed reports', async () => {
  seed('serviceRequests', 205, {
    status: 'pending',
    ownerId: 'owner',
    photoReviewStatus: 'pending',
  });
  seed('providers', 101, {});
  seed('archivedProviders', 101, { archiveStatus: 'unpublished' });
  seed('reports', 100, { status: 'closed', providerId: 'p', reason: 'closed' });
  mockRows.get('reports')!.push({
    id: 'old-open',
    data: () => ({ status: 'open', providerId: 'p', reason: 'open' }),
  });
  const result = await fetchModeration(db);
  expect(result.requests).toHaveLength(205);
  expect(result.services).toHaveLength(202);
  expect(
    result.reports.filter((r) => r.status === 'open').map((r) => r.id),
  ).toEqual(['old-open']);
});

it('includes ownership claims and support tickets beyond their old limits', async () => {
  seed('serviceClaims', 201, { status: 'pending', createdAt: '2026-12-07' });
  seed('supportRequests', 101, {
    kind: 'support',
    status: 'received',
    ownerId: 'owner',
    message: 'QA',
  });
  expect(await fetchAdminServiceClaims(db, 'pending')).toHaveLength(201);
  expect(await fetchSupportRequests(db)).toHaveLength(101);
});
