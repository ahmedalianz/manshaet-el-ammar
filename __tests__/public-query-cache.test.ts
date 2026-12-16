import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  QueryClient,
  QueryObserver,
  InfiniteQueryObserver,
} from '@tanstack/react-query';
import {
  persistPublicQueries,
  restorePublicQueries,
  refreshStalePublicQueries,
  trimPublicPages,
} from '../src/lib/publicQueryCache';

const key = ['public', 'providers', 'pages'];
beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-14T10:00:00Z'));
  await AsyncStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
});

it('persists only public data, preserves freshness, and serializes the first-page cursor', async () => {
  const client = new QueryClient();
  const stop = persistPublicQueries(client);
  const cursor = {
    id: 'last',
    data: () => ({ publishedAt: { seconds: 100, nanoseconds: 0 } }),
  };
  client.setQueryData(key, {
    pages: [
      { items: [{ id: 'a' }], nextCursor: cursor },
      { items: [{ id: 'b' }] },
    ],
    pageParams: [undefined, cursor],
  });
  client.setQueryData(['private', 'uid', 'profile'], {
    email: 'private@example.test',
  });
  await jest.advanceTimersByTimeAsync(400);
  const restored = new QueryClient();
  await restorePublicQueries(restored);
  expect(restored.getQueryData(key)).toEqual({
    pages: [
      {
        items: [{ id: 'a' }],
        nextCursor: {
          id: 'last',
          ratingAverage: 0,
          ratingCount: 0,
          publishedAt: { seconds: 100, nanoseconds: 0 },
        },
      },
    ],
    pageParams: [null],
  });
  expect(restored.getQueryData(['private', 'uid', 'profile'])).toBeUndefined();
  jest.setSystemTime(new Date('2026-12-14T10:06:00Z'));
  const expired = new QueryClient();
  await restorePublicQueries(expired);
  expect(expired.getQueryData(key)).toBeUndefined();
  stop();
  client.clear();
  restored.clear();
  expired.clear();
});

it('does not fetch on a fresh resume and trims stale pages before fetching once', async () => {
  const client = new QueryClient();
  client.setQueryData(key, {
    pages: [{ items: ['first'] }, { items: ['second'] }],
    pageParams: [undefined, 'next'],
  });
  const fetch = jest.fn(async () => ({
    pages: [{ items: ['updated'] }],
    pageParams: [undefined],
  }));
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: fetch,
    staleTime: 300_000,
  });
  const unsubscribe = observer.subscribe(() => {});
  await refreshStalePublicQueries(client);
  expect(fetch).not.toHaveBeenCalled();
  jest.setSystemTime(new Date('2026-12-14T10:06:00Z'));
  trimPublicPages(client, true);
  expect((client.getQueryData(key) as { pages: unknown[] }).pages).toHaveLength(
    1,
  );
  await refreshStalePublicQueries(client);
  expect(fetch).toHaveBeenCalledTimes(1);
  unsubscribe();
  client.clear();
});

it('does not hydrate invalidated data or failed offline fallback as fresh', async () => {
  const client = new QueryClient();
  const stop = persistPublicQueries(client);
  client.setQueryData(['public', 'provider', 'a'], {
    id: 'a',
    cachedAt: 'old',
  });
  client.setQueryData(['public', 'categories'], [{ id: 'category' }]);
  await client.invalidateQueries({ queryKey: ['public', 'categories'] });
  await jest.advanceTimersByTimeAsync(400);
  const restored = new QueryClient();
  await restorePublicQueries(restored);
  expect(restored.getQueryData(['public', 'provider', 'a'])).toBeUndefined();
  expect(restored.getQueryData(['public', 'categories'])).toBeUndefined();
  stop();
  client.clear();
  restored.clear();
});

it('refreshes only the first page after invalidation and still loads the next page on demand', async () => {
  const client = new QueryClient();
  const stop = persistPublicQueries(client);
  client.setQueryData(key, {
    pages: [{ items: ['a'], nextCursor: 'next' }, { items: ['b'] }],
    pageParams: [undefined, 'next'],
  });
  const fetch = jest.fn(async ({ pageParam }: { pageParam: unknown }) => ({
    items: [pageParam ?? 'fresh'],
    nextCursor: pageParam ? undefined : 'next',
  }));
  const observer = new InfiniteQueryObserver(client, {
    queryKey: key,
    queryFn: fetch,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor as string | undefined,
    staleTime: 300_000,
  });
  const unsubscribe = observer.subscribe(() => {});
  await client.invalidateQueries({ queryKey: key });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(observer.getCurrentResult().data?.pages).toHaveLength(1);
  await observer.fetchNextPage();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(observer.getCurrentResult().data?.pages).toHaveLength(2);
  unsubscribe();
  stop();
  client.clear();
});
