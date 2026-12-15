import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from '@firebase/firestore';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { AdminGuard, AdminPage } from '../../features/admin/AdminUi';
import type { Review } from '../../features/reviews/ServiceReviews';
import {
  ReviewButton,
  reviewText,
  isolateReviewValue,
} from '../../features/reviews/ReviewUi';
import { typography } from '../../theme/typography';
import { reviewRequest } from '../../features/reviews/api';
import { db } from '../../lib/firebase/firestore';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function ReviewsPage() {
  return (
    <AdminGuard>
      <Reviews />
    </AdminGuard>
  );
}
function Reviews() {
  const { colors } = useAppTheme();
  const client = useQueryClient();
  const [status, setStatus] = useState('pending');
  const result = useInfiniteQuery({
    queryKey: ['admin', 'reviews', status],
    initialPageParam: undefined as QueryDocumentSnapshot | undefined,
    queryFn: async ({ pageParam }) => {
      if (!db) throw new Error('Database unavailable');
      const snapshot = await getDocs(
        query(
          collection(db, 'serviceReviews'),
          where('status', '==', status),
          orderBy('updatedAt', 'desc'),
          ...(pageParam ? [startAfter(pageParam)] : []),
          limit(20),
        ),
      );
      return {
        rows: snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Review),
        cursor: snapshot.size === 20 ? snapshot.docs.at(-1) : undefined,
      };
    },
    getNextPageParam: (page) => page.cursor,
    staleTime: 30_000,
  });
  return (
    <AdminPage title="تقييمات الخدمات">
      <View style={{ gap: 12 }}>
        <Text
          style={{
            ...reviewText,
            ...typography.body,

            color: colors.textPrimary,
          }}
        >
          هوية الكاتب ظاهرة للإدارة فقط. الموافقة لا تثبت استخدام الخدمة.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['pending', 'قيد المراجعة'],
            ['approved', 'الموافق عليها'],
            ['rejected', 'المرفوضة والمحذوفة'],
          ].map(([value, label]) => (
            <ReviewButton
              key={value}
              title={`${status === value ? '✓ ' : ''}${label}`}
              onPress={() => setStatus(value)}
            />
          ))}
        </View>
        {result.isPending && <ActivityIndicator />}
        {result.isError && (
          <ReviewButton
            title="تعذر التحميل — إعادة المحاولة"
            onPress={() => void result.refetch()}
          />
        )}
        {result.data?.pages
          .flatMap((p) => p.rows)
          .map((review) => (
            <ModerateReview
              key={`${review.id}:${review.revision}:${review.status}`}
              review={review}
              onDone={async () => {
                await Promise.all([
                  client.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
                  client.invalidateQueries({ queryKey: ['public'] }),
                  client.invalidateQueries({ queryKey: ['reviews'] }),
                ]);
              }}
            />
          ))}
        {result.data?.pages[0].rows.length === 0 && (
          <Text
            style={{
              ...reviewText,
              ...typography.body,

              color: colors.textPrimary,
            }}
          >
            لا توجد تقييمات
          </Text>
        )}
        {result.hasNextPage && (
          <ReviewButton
            title="تحميل المزيد"
            disabled={result.isFetchingNextPage}
            onPress={() => void result.fetchNextPage()}
          />
        )}
      </View>
    </AdminPage>
  );
}
function ModerateReview({
  review,
  onDone,
}: {
  review: Review;
  onDone: () => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const decide = async (decision: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await reviewRequest(`/v1/reviews/${review.id}`, {
        method: 'POST',
        body: JSON.stringify({ decision, revision: review.revision, reason }),
      });
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حفظ القرار');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View
      style={{
        padding: 16,
        gap: 10,
        borderRadius: 16,
        backgroundColor: colors.surface,
      }}
    >
      {[
        isolateReviewValue(review.serviceName),
        `الخدمة: ${isolateReviewValue(review.serviceId)}`,
        `الكاتب: ${review.authorName || 'بدون اسم'}`,
        review.authorEmail ? isolateReviewValue(review.authorEmail) : '',
        `معرّف الكاتب: ${isolateReviewValue(review.authorId)}`,
        review.updatedAt
          ? `آخر إرسال: ${new Date(review.updatedAt).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}`
          : '',
        `${review.pending.rating} ★`,
        review.pending.comment,
      ]
        .filter(Boolean)
        .map((text, i) => (
          <Text
            key={i}
            selectable
            style={{
              ...reviewText,
              ...typography.body,

              color: colors.textPrimary,
            }}
          >
            {text}
          </Text>
        ))}
      {review.approved && (
        <Text
          style={{
            ...reviewText,
            ...typography.body,

            color: colors.primaryDark,
          }}
        >
          المنشور حاليًا: {review.approved.rating} ★ {review.approved.comment}
        </Text>
      )}
      {!!review.reason && (
        <Text
          style={{
            ...reviewText,
            ...typography.body,

            color: colors.textPrimary,
          }}
        >
          سبب القرار: {review.reason}
        </Text>
      )}
      <TextInput
        accessibilityLabel="سبب رفض أو حذف التقييم"
        placeholder="سبب الرفض أو الحذف (مطلوب)"
        placeholderTextColor={colors.textPrimary}
        value={reason}
        onChangeText={setReason}
        maxLength={1000}
        multiline
        editable={!busy}
        style={{
          ...reviewText,
          ...typography.body,

          color: colors.textPrimary,
          padding: 12,
          borderWidth: 1,
          borderColor: colors.surfaceContainer,
        }}
      />
      {review.status === 'pending' && (
        <>
          <ReviewButton
            title="الموافقة والنشر"
            disabled={busy}
            onPress={() => void decide('approve')}
          />
          <ReviewButton
            title="رفض التعديل أو التقييم"
            disabled={busy || !reason.trim()}
            onPress={() => void decide('reject')}
          />
        </>
      )}
      {review.approved && (
        <ReviewButton
          title="إزالة التقييم المنشور"
          disabled={busy || !reason.trim()}
          onPress={() => void decide('remove')}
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
    </View>
  );
}
