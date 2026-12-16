import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  ReviewOverview,
  PublishedReviewCard,
  reviewGold,
} from './ReviewPresentation';
import { ReviewButton, reviewText } from './ReviewUi';
import { typography } from '../../theme/typography';
import { useState } from 'react';
import { ActivityIndicator, Alert, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  collection,
  getDocs,
  getCountFromServer,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from '@firebase/firestore';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { db } from '../../lib/firebase/firestore';
import { useAuth } from '../auth/AuthProvider';
import { reviewRequest } from './api';
import { useAppTheme } from '../../theme/ThemeProvider';
import { MotionPressable } from '../../components/ui/Motion';
import type { ServiceProvider } from '../discovery/types';

export type Review = {
  id: string;
  serviceId: string;
  serviceName: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  createdAt?: string;
  updatedAt?: string;
  reviewedAt?: string;
  revision: number;
  status: string;
  reason: string;
  pending: { rating: number; comment: string };
  approved?: { rating: number; comment: string } | null;
};
export function ServiceReviews({ provider }: { provider: ServiceProvider }) {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const own = useQuery({
    queryKey: ['reviews', 'own', user?.uid, provider.id],
    enabled: !!user,
    queryFn: () =>
      reviewRequest<{ review: Review | null }>(
        `/v1/services/${provider.id}/review`,
      ),
    staleTime: 60_000,
  });
  const reviews = useInfiniteQuery({
    queryKey: ['public', 'reviews', provider.id],
    enabled: Boolean(db && provider.ratingCount),
    initialPageParam: undefined as QueryDocumentSnapshot | undefined,
    queryFn: async ({ pageParam }) => {
      if (!db) throw new Error('التقييمات مش متاحة حاليًا');
      const snapshot = await getDocs(
        query(
          collection(db, 'publishedReviews'),
          where('serviceId', '==', provider.id),
          orderBy('publishedAt', 'desc'),
          orderBy('__name__', 'desc'),
          ...(pageParam ? [startAfter(pageParam)] : []),
          limit(10),
        ),
      );
      return {
        rows: snapshot.docs.map(
          (d) =>
            ({ id: d.id, ...d.data() }) as {
              id: string;
              rating: number;
              comment: string;
              publishedAt: string;
            },
        ),
        cursor: snapshot.size === 10 ? snapshot.docs.at(-1) : undefined,
      };
    },
    getNextPageParam: (page) => page.cursor,
    staleTime: 5 * 60_000,
  });
  const published = reviews.data?.pages.flatMap((page) => page.rows) ?? [];
  const count = provider.ratingCount ?? 0;
  // Most services fit the existing first page: reuse it without extra reads.
  // For larger services fetch five cached counts, never the entire review history.
  const complete = reviews.isSuccess && published.length >= count;
  const distributionQuery = useQuery({
    queryKey: [
      'public',
      'reviewDistribution',
      provider.id,
      count,
      provider.ratingSum,
    ],
    enabled: Boolean(db && reviews.isSuccess && count > 0 && !complete),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      Promise.all(
        [1, 2, 3, 4, 5].map(async (rating) => {
          const result = await getCountFromServer(
            query(
              collection(db!, 'publishedReviews'),
              where('serviceId', '==', provider.id),
              where('rating', '==', rating),
            ),
          );
          return result.data().count;
        }),
      ),
  });
  const distribution = !count
    ? [0, 0, 0, 0, 0]
    : complete
      ? [1, 2, 3, 4, 5].map(
          (rating) =>
            published.filter((review) => review.rating === rating).length,
        )
      : distributionQuery.data;
  const refresh = async (remove: boolean) => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['reviews'] }),
      ...(remove ? [client.invalidateQueries({ queryKey: ['public'] })] : []),
    ]);
  };
  const save = async (remove = false) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await reviewRequest(
        `/v1/services/${provider.id}/review`,
        remove
          ? { method: 'DELETE' }
          : {
              method: 'POST',
              body: JSON.stringify({
                rating: stars,
                comment: comment.trim(),
                revision: own.data?.review?.revision ?? 0,
              }),
            },
      );
      setEditing(false);
      await refresh(remove);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حفظ التقييم');
      void own.refetch();
    } finally {
      setBusy(false);
    }
  };
  const current = own.data?.review;
  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        backgroundColor: colors.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          direction: 'rtl',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <MaterialCommunityIcons name="star" size={27} color={reviewGold} />
        <Text
          style={{
            ...typography.sectionTitle,
            ...reviewText,
            color: colors.primaryDark,
            flex: 1,
            minWidth: 130,
          }}
        >
          تقييمات الخدمة
        </Text>
        <Text
          style={{
            ...typography.caption,
            ...reviewText,
            color: colors.textSecondary,
          }}
        >
          {count === 1
            ? '(تقييم واحد)'
            : count === 2
              ? '(تقييمان)'
              : `(${count} تقييمات)`}
        </Text>
      </View>
      <ReviewOverview
        count={count}
        sum={provider.ratingSum ?? 0}
        distribution={distribution}
      />
      {!count && (
        <Text
          style={{
            ...typography.body,
            ...reviewText,
            color: colors.textSecondary,
          }}
        >
          لا توجد تقييمات بعد
        </Text>
      )}
      {distributionQuery.isError && !complete && (
        <ReviewButton
          title="تعذر تحميل توزيع النجوم — حاول تاني"
          onPress={() => void distributionQuery.refetch()}
        />
      )}
      {own.isError && (
        <ReviewButton
          title="تعذر تحميل تقييمك — حاول تاني"
          onPress={() => void own.refetch()}
        />
      )}
      {current && current.status !== 'approved' && (
        <View
          style={{
            gap: 6,
            padding: 12,
            borderRadius: 14,
            backgroundColor: colors.surfaceLow,
          }}
        >
          <Text
            style={{
              ...reviewText,
              ...typography.body,

              color: colors.primaryDark,
            }}
          >
            تقييمك: {current.pending.rating} ★ —{' '}
            {current.status === 'pending'
              ? 'قيد المراجعة'
              : current.status === 'approved'
                ? 'تمت الموافقة'
                : 'لم تتم الموافقة'}
          </Text>
          <Text
            style={{
              ...reviewText,
              ...typography.body,

              color: colors.textPrimary,
            }}
          >
            {current.pending.comment}
          </Text>
          {!!current.reason && (
            <Text
              style={{
                ...reviewText,
                ...typography.body,

                color: colors.textPrimary,
              }}
            >
              {current.reason}
            </Text>
          )}
        </View>
      )}
      {!editing && (
        <ReviewButton
          disabled={busy || (!!user && (own.isPending || own.isError))}
          primary
          title={current ? 'تعديل تقييمك' : 'أضف تقييمك'}
          onPress={() => {
            if (!user) {
              router.push({
                pathname: '/provider/sign-in',
                params: { next: 'review', providerId: provider.id },
              });
              return;
            }
            setStars(current?.pending.rating ?? 0);
            setComment(current?.pending.comment ?? '');
            setEditing(true);
          }}
        />
      )}
      {editing && (
        <View
          style={{
            gap: 10,
            padding: 12,
            borderRadius: 16,
            backgroundColor: colors.surfaceLow,
          }}
        >
          <Text
            style={{
              ...typography.caption,
              ...reviewText,
              color: colors.textSecondary,
            }}
          >
            التقييم بيظهر باسم «مستخدم مجهول».
            النجوم والتعليق بيظهروا بعد الموافقة.
          </Text>
          <View
            style={{
              flexDirection: 'row',
              direction: 'rtl',
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <MotionPressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`${n} من 5 نجوم`}
                accessibilityState={{ checked: stars === n }}
                disabled={busy}
                onPress={() => setStars(n)}
                style={{ padding: 10 }}
              >
                <MaterialCommunityIcons
                  name={n <= stars ? 'star' : 'star-outline'}
                  size={32}
                  color={n <= stars ? reviewGold : colors.muted}
                />
              </MotionPressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="تعليق اختياري"
            placeholder="احكي تجربتك (اختياري)"
            placeholderTextColor={colors.textPrimary}
            multiline
            maxLength={1000}
            editable={!busy}
            value={comment}
            onChangeText={setComment}
            style={{
              ...reviewText,
              ...typography.body,

              color: colors.textPrimary,
              borderWidth: 1,
              borderColor: colors.surfaceContainer,
              borderRadius: 12,
              padding: 12,
              minHeight: 80,
            }}
          />
          {current?.approved && (
            <Text
              style={{
                ...reviewText,
                ...typography.body,

                color: colors.textPrimary,
              }}
            >
              التقييم السابق هيفضل ظاهر لحد الموافقة على التعديل.
            </Text>
          )}
          <ReviewButton
            primary
            title={busy ? 'جارٍ الحفظ...' : 'إرسال للمراجعة'}
            disabled={busy || !stars}
            onPress={() => void save()}
          />
          <ReviewButton
            title="إلغاء"
            disabled={busy}
            onPress={() => setEditing(false)}
          />
        </View>
      )}
      {current && (
        <ReviewButton
          quiet
          title="حذف تقييمك"
          disabled={busy}
          onPress={() =>
            Alert.alert('حذف التقييم؟', 'هيتم حذف تقييمك والنجوم المنشورة.', [
              { text: 'إلغاء', style: 'cancel' },
              {
                text: 'حذف',
                style: 'destructive',
                onPress: () => void save(true),
              },
            ])
          }
        />
      )}
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={{
            ...reviewText,
            ...typography.body,

            color: colors.textPrimary,
          }}
        >
          {error}
        </Text>
      )}
      {reviews.isLoading && <ActivityIndicator />}
      {reviews.isError && (
        <ReviewButton
          title="تعذر تحميل التقييمات — حاول تاني"
          onPress={() => void reviews.refetch()}
        />
      )}
      {published.filter((review) => review.comment?.trim()).map((review) => (
        <PublishedReviewCard key={review.id} review={review} />
      ))}
      {reviews.hasNextPage && (
        <ReviewButton
          title="المزيد من التقييمات"
          disabled={reviews.isFetchingNextPage}
          onPress={() => void reviews.fetchNextPage()}
        />
      )}
    </View>
  );
}
