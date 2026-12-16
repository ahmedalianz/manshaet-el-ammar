import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MotionPressable } from '../../components/ui/Motion';
import {
  AdminReviewCard,
  AdminReviewDialog,
} from '../../features/admin/AdminReviewCard';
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
import { ReviewButton, reviewText } from '../../features/reviews/ReviewUi';
import { typography } from '../../theme/typography';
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
  const [selected, setSelected] = useState<Review | null>(null);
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
  const rows = result.data?.pages.flatMap((page) => page.rows) ?? [];
  return (
    <AdminPage title="تقييمات الخدمات" scroll={false}>
      <FlatList
        key={status}
        data={rows}
        keyExtractor={(review) => review.id}
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 28,
          gap: 12,
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        refreshing={result.isRefetching && !result.isFetchingNextPage}
        onRefresh={() => void result.refetch()}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingBottom: 4 }}>
            <View
              style={{
                flexDirection: 'row',
                direction: 'rtl',
                gap: 10,
                padding: 12,
                borderRadius: 16,
                backgroundColor: colors.surfaceContainer,
                alignItems: 'center',
              }}
            >
              <MaterialCommunityIcons
                name="shield-lock-outline"
                size={23}
                color={colors.primaryDark}
              />
              <Text
                style={{
                  ...reviewText,
                  ...typography.caption,
                  color: colors.primaryDark,
                  flex: 1,
                }}
              >
                هوية الكاتب للإدارة فقط. التقييم بيظهر للناس باسم مستخدم مجهول.
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                direction: 'rtl',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              {(
                [
                  ['pending', 'قيد المراجعة', 'clock-outline'],
                  ['approved', 'المنشورة', 'check-circle-outline'],
                  ['rejected', 'المرفوضة', 'close-circle-outline'],
                ] as const
              ).map(([value, label, icon]) => {
                const selected = status === value;
                return (
                  <MotionPressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    onPress={() => setStatus(value)}
                    style={{
                      flexGrow: 1,
                      flexBasis: 95,
                      minHeight: 48,
                      padding: 10,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: selected
                        ? colors.actionBackground
                        : colors.border,
                      backgroundColor: selected
                        ? colors.actionBackground
                        : colors.surface,
                      flexDirection: 'row',
                      direction: 'rtl',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <MaterialCommunityIcons
                      name={icon}
                      size={18}
                      color={selected ? colors.onPrimary : colors.muted}
                    />
                    <Text
                      style={{
                        ...typography.label,
                        textAlign: 'center',
                        flexShrink: 1,
                        color: selected
                          ? colors.onPrimary
                          : colors.textSecondary,
                      }}
                    >
                      {label}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
            <View
              style={{
                flexDirection: 'row',
                direction: 'rtl',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Text
                style={{
                  ...typography.label,
                  ...reviewText,
                  color: colors.textPrimary,
                }}
              >
                {status === 'pending'
                  ? 'بانتظار قرارك'
                  : status === 'approved'
                    ? 'تقييمات تمت الموافقة عليها'
                    : 'تقييمات مرفوضة أو محذوفة'}
              </Text>
              <Text
                style={{
                  ...typography.caption,
                  ...reviewText,
                  color: colors.muted,
                }}
              >
                {rows.length
                  ? `عرض ${rows.length.toLocaleString('ar-EG')} تقييم • الأحدث أولًا`
                  : 'الأحدث أولًا'}
              </Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <AdminReviewCard review={item} onOpen={() => setSelected(item)} />
        )}
        ListEmptyComponent={
          result.isPending ? (
            <ActivityIndicator
              accessibilityLabel="تحميل التقييمات"
              color={colors.primary}
              style={{ padding: 40 }}
            />
          ) : result.isError ? undefined : (
            <View style={{ alignItems: 'center', padding: 28, gap: 12 }}>
              <MaterialCommunityIcons
                name={
                  status === 'pending' ? 'check-all' : 'comment-text-outline'
                }
                size={42}
                color={colors.accent}
              />
              <Text
                style={{
                  ...typography.sectionTitle,
                  textAlign: 'center',
                  color: colors.textPrimary,
                }}
              >
                {status === 'pending'
                  ? 'مفيش تقييمات مستنية مراجعة'
                  : 'لا توجد تقييمات هنا'}
              </Text>
              <Text
                style={{
                  ...typography.body,
                  textAlign: 'center',
                  color: colors.textSecondary,
                }}
              >
                {status === 'pending'
                  ? 'أي تقييم جديد أو تعديل هيظهر هنا قبل نشره.'
                  : 'اسحب لتحديث القائمة أو اختار حالة تانية.'}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 10 }}>
            {result.isError && (
              <ReviewButton
                title="تعذر التحميل — إعادة المحاولة"
                onPress={() => void result.refetch()}
              />
            )}
            {result.hasNextPage && (
              <ReviewButton
                title={
                  result.isFetchingNextPage ? 'جاري التحميل…' : 'تحميل المزيد'
                }
                disabled={result.isFetchingNextPage}
                onPress={() => void result.fetchNextPage()}
              />
            )}
          </View>
        }
      />
      {selected && (
        <AdminReviewDialog
          key={`${selected.id}:${selected.revision}:${selected.status}`}
          review={selected}
          onClose={() => setSelected(null)}
          onDone={async () => {
            await Promise.all([
              client.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
              client.invalidateQueries({ queryKey: ['public'] }),
              client.invalidateQueries({ queryKey: ['reviews'] }),
            ]);
            setSelected(null);
          }}
        />
      )}
    </AdminPage>
  );
}
