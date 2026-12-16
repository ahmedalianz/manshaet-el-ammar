import type { ProviderPage } from '../features/provider/firebaseRepository';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  dehydrate,
  hydrate,
  type QueryClient,
  type DehydratedState,
  type InfiniteData,
} from '@tanstack/react-query';

const KEY = 'directory.query-cache.v2';
export const PUBLIC_LIST_FRESH_MS = 5 * 60_000;
export const PUBLIC_DETAIL_FRESH_MS = 2 * 60_000;
export const PUBLIC_COUNT_FRESH_MS = 10 * 60_000;
export const PUBLIC_CATEGORY_FRESH_MS = 30 * 60_000;

export function publicFreshness(key: readonly unknown[]) {
  if (key[1] === 'categories') return PUBLIC_CATEGORY_FRESH_MS;
  if (key[1] === 'provider-total' || key[1] === 'category-total')
    return PUBLIC_COUNT_FRESH_MS;
  if (key[1] === 'provider') return PUBLIC_DETAIL_FRESH_MS;
  return PUBLIC_LIST_FRESH_MS;
}

// Refreshing an infinite query otherwise re-reads every previously loaded page.
export function trimPublicPages(client: QueryClient, staleOnly = false) {
  for (const query of client
    .getQueryCache()
    .findAll({ queryKey: ['public'] })) {
    if (
      query.queryKey.at(-1) !== 'pages' ||
      (staleOnly &&
        Date.now() - query.state.dataUpdatedAt <
          publicFreshness(query.queryKey) &&
        !query.state.isInvalidated)
    )
      continue;
    const data = query.state.data as InfiniteData<unknown> | undefined;
    if (data?.pages.length && data.pages.length > 1) {
      const invalidated = query.state.isInvalidated;
      client.setQueryData(
        query.queryKey,
        {
          pages: data.pages.slice(0, 1),
          pageParams: data.pageParams.slice(0, 1),
        },
        { updatedAt: query.state.dataUpdatedAt },
      );
      if (invalidated) query.invalidate();
    }
  }
}

export async function restorePublicQueries(client: QueryClient) {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as DehydratedState;
    if (!Array.isArray(saved.queries)) return;
    hydrate(client, {
      mutations: [],
      queries: saved.queries.filter(
        (query) =>
          Array.isArray(query.queryKey) &&
          query.queryKey[0] === 'public' &&
          [
            'providers',
            'category',
            'provider',
            'categories',
            'provider-total',
            'category-total',
          ].includes(String(query.queryKey[1])) &&
          query.state.status === 'success' &&
          !query.state.isInvalidated &&
          Number.isFinite(query.state.dataUpdatedAt) &&
          query.state.dataUpdatedAt <= Date.now() &&
          Date.now() - query.state.dataUpdatedAt <
            publicFreshness(query.queryKey),
      ),
    });
  } catch {
    /* Storage is optional; fall back to normal server queries. */
  }
}

export function persistPublicQueries(client: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writes = Promise.resolve();
  const save = () => {
    const snapshot = dehydrate(client, {
      shouldDehydrateQuery: (query) =>
        query.queryKey[0] === 'public' &&
        query.state.status === 'success' &&
        !query.state.isInvalidated &&
        Date.now() - query.state.dataUpdatedAt <
          publicFreshness(query.queryKey),
    });
    // Snapshots contain native Firestore cursor objects. Persist only their ordering values.
    snapshot.queries = snapshot.queries.filter((query) => {
      const data = query.state.data as {
        cachedAt?: string;
        pages?: ProviderPage[];
      };
      if (
        data?.cachedAt ||
        (Array.isArray(data) && data.some((item) => item?.cachedAt))
      )
        return false;
      if (query.queryKey.at(-1) !== 'pages') return true;
      const first = data?.pages?.[0];
      if (!first || first.items?.some((item) => item.cachedAt)) return false;
      const cursor = first.nextCursor;
      if (cursor && typeof cursor !== 'object') return false;
      const publishedAt =
        cursor &&
        ('data' in cursor ? cursor.data().publishedAt : cursor.publishedAt);
      if (
        cursor &&
        (!publishedAt ||
          !Number.isFinite(publishedAt.seconds) ||
          !Number.isFinite(publishedAt.nanoseconds))
      )
        return false;
      query.state = {
        ...query.state,
        data: {
          pages: [
            {
              ...first,
              nextCursor: cursor
                ? {
                    id: cursor.id,
                    ratingAverage: 'data' in cursor ? cursor.data().ratingAverage ?? 0 : cursor.ratingAverage ?? 0,
                    ratingCount: 'data' in cursor ? cursor.data().ratingCount ?? 0 : cursor.ratingCount ?? 0,
                    publishedAt: {
                      seconds: publishedAt.seconds,
                      nanoseconds: publishedAt.nanoseconds,
                    },
                  }
                : undefined,
            },
          ],
          pageParams: [undefined],
        },
      };
      return true;
    });
    const serialized = JSON.stringify(snapshot);
    writes = writes
      .then(() => AsyncStorage.setItem(KEY, serialized))
      .catch(() => {});
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (
      event.query.queryKey[0] === 'public' &&
      (event.type === 'observerAdded' ||
        (event.type === 'updated' && event.action.type === 'invalidate'))
    )
      trimPublicPages(client, true);
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 300);
  });
  return () => {
    unsubscribe();
    if (timer) clearTimeout(timer);
    save();
  };
}

export function refreshStalePublicQueries(client: QueryClient) {
  trimPublicPages(client, true);
  return client.refetchQueries({
    queryKey: ['public'],
    type: 'active',
    predicate: (query) =>
      query.state.isInvalidated ||
      Date.now() - query.state.dataUpdatedAt >= publicFreshness(query.queryKey),
  });
}
