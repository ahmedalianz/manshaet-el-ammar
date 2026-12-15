import { Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';
import { reviewText } from './ReviewUi';

export const reviewGold = '#FFB400';
export function ReviewStars({
  rating,
  size = 20,
}: {
  rating: number;
  size?: number;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${rating} من 5 نجوم`}
      style={{ flexDirection: 'row', direction: 'rtl', gap: 2 }}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <MaterialCommunityIcons
          key={star}
          name={
            rating >= star
              ? 'star'
              : rating >= star - 0.5
                ? 'star-half-full'
                : 'star-outline'
          }
          size={size}
          color={rating >= star - 0.5 ? reviewGold : colors.muted}
        />
      ))}
    </View>
  );
}
export function ReviewOverview({
  count,
  sum,
  distribution,
}: {
  count: number;
  sum: number;
  distribution?: number[];
}) {
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 350 || fontScale > 1.3;
  const total = distribution?.reduce((a, b) => a + b, 0) ?? count;
  return (
    <View
      style={{
        flexDirection: stacked ? 'column' : 'row',
        direction: 'rtl',
        gap: 16,
        alignItems: stacked ? 'stretch' : 'center',
      }}
    >
      <View
        style={{
          padding: 16,
          gap: 8,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 18,
          backgroundColor: colors.categorySand,
          ...(stacked ? {} : { flex: 0.9 }),
        }}
      >
        <Text
          accessibilityLabel={
            count
              ? `متوسط التقييم ${(sum / count).toFixed(1)} من 5`
              : 'لا توجد تقييمات بعد'
          }
          style={{
            ...typography.hero,
            fontSize: 40,
            lineHeight: 54,
            color: colors.primaryDark,
          }}
        >
          {count ? (sum / count).toFixed(1) : '—'}
        </Text>
        <ReviewStars rating={count ? sum / count : 0} size={22} />
      </View>
      <View style={{ flex: stacked ? undefined : 1.4, gap: 7 }}>
        {[5, 4, 3, 2, 1].map((star) => {
          const value = distribution?.[star - 1];
          const fraction = total && value !== undefined ? value / total : 0;
          return (
            <View
              key={star}
              accessible
              accessibilityLabel={
                value === undefined
                  ? `توزيع ${star} نجوم جارٍ التحميل`
                  : `${star} نجوم: ${value} تقييم`
              }
              style={{
                direction: 'ltr',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Text
                style={{
                  ...typography.caption,
                  color: colors.textPrimary,
                  minWidth: 12,
                }}
              >
                {star}
              </Text>
              <MaterialCommunityIcons
                name="star"
                size={15}
                color={reviewGold}
              />
              <View
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 5,
                  overflow: 'hidden',
                  backgroundColor: colors.border,
                }}
              >
                <View
                  style={{
                    width: `${Math.min(100, fraction * 100)}%`,
                    height: '100%',
                    borderRadius: 5,
                    backgroundColor: reviewGold,
                  }}
                />
              </View>
              <Text
                style={{
                  ...typography.caption,
                  minWidth: 20,
                  textAlign: 'center',
                  color: colors.textSecondary,
                }}
              >
                {value ?? '—'}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
export function PublishedReviewCard({
  review,
}: {
  review: { id: string; rating: number; comment: string; publishedAt: string };
}) {
  const { colors } = useAppTheme();
  const date = new Date(review.publishedAt);
  return (
    <View
      style={{
        padding: 14,
        gap: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceLow,
        borderRadius: 18,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          direction: 'rtl',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceContainer,
          }}
        >
          <MaterialCommunityIcons
            name="account-outline"
            size={27}
            color={colors.accent}
          />
        </View>
        <View style={{ flex: 1, minWidth: 130, gap: 2 }}>
          <Text
            style={{
              ...typography.title,
              ...reviewText,
              color: colors.primaryDark,
            }}
          >
            مستخدم مجهول
          </Text>
          {!Number.isNaN(date.getTime()) && (
            <Text
              style={{
                ...typography.caption,
                ...reviewText,
                color: colors.textSecondary,
              }}
            >
              {date.toLocaleDateString('ar-EG', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                timeZone: 'Africa/Cairo',
              })}
            </Text>
          )}
        </View>
        <ReviewStars rating={review.rating} />
      </View>
      {!!review.comment && (
        <Text
          style={{
            ...typography.body,
            ...reviewText,
            color: colors.textPrimary,
          }}
        >
          {review.comment}
        </Text>
      )}
    </View>
  );
}
