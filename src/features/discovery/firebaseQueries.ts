import { compareProviderRatings } from './ratingOrder';
import {
  PUBLIC_DETAIL_FRESH_MS,
  PUBLIC_COUNT_FRESH_MS,
  trimPublicPages,
} from '../../lib/publicQueryCache';
import { useLocalDirectory } from '../local/LocalDirectory';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { db } from '../../lib/firebase/firestore';
import {
  fetchProvider,
  fetchCategoryProviders,
  fetchProviderTotal,
  type ProviderCursor,
} from '../provider/firebaseRepository';
export function usePublicProvider(id: string | undefined) {
  const local = useLocalDirectory();
  const cached = id ? local.getCachedProvider(id) : undefined;
  const result = useQuery({
    queryKey: ['public', 'provider', id],
    queryFn: () => fetchProvider(db!, id!),
    enabled: Boolean(db && id),
    staleTime: PUBLIC_DETAIL_FRESH_MS,
    refetchInterval: (query) => (query.state.data?.cachedAt ? 30_000 : false),
  });
  const data =
    id && local.unavailableIds.includes(id)
      ? null
      : result.data === undefined
        ? cached
        : result.data;
  return { ...result, data, isPending: result.isPending && !cached };
}
export function useCategoryProviders(id: string | undefined) {
  const client = useQueryClient();
  const local = useLocalDirectory();
  const cached = local
    .getCachedProviders()
    .filter((item) => item.categoryId === id);
  const pages = useInfiniteQuery({
    queryKey: ['public', 'category', id, 'pages'],
    initialPageParam: undefined as ProviderCursor,
    queryFn: ({ pageParam }) => fetchCategoryProviders(db!, id!, pageParam),
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) =>
        page.items.some((item) => item.cachedAt),
      )
        ? 30_000
        : false,
    enabled: Boolean(db && id),
    staleTime: 5 * 60_000,
  });
  const count = useQuery({
    queryKey: ['public', 'category-total', id],
    queryFn: () => fetchProviderTotal(db!, id!),
    enabled: Boolean(db && id),
    staleTime: PUBLIC_COUNT_FRESH_MS,
  });
  return {
    ...pages,
    isPending: pages.isPending && !cached.length,
    data: (pages.data
      ? [
          ...new Map(
            pages.data.pages
              .flatMap((page) => page.items)
              .map((item) => [item.id, item]),
          ).values(),
        ]
      : cached.length
        ? cached
        : undefined
    )?.sort(compareProviderRatings),
    total: count.data,
    loadMore: () => pages.fetchNextPage({ cancelRefetch: false }),
    refetch: () => {
      trimPublicPages(client);
      return Promise.all([pages.refetch(), count.refetch()]);
    },
  };
}
