import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { MotionPressable } from '../../components/ui/Motion';
import { typography } from '../../theme/typography';
import type { ServiceProvider } from '../discovery/types';
// Match the app's RTL text convention; physical right alignment is mirrored on Android.
export const reviewText = {
  writingDirection: 'rtl',
  textAlign: 'auto',
} as const;
export const isolateReviewValue = (value: string) => `\u2066${value}\u2069`;
export function RatingSummary({
  provider,
}: {
  provider: Pick<ServiceProvider, 'ratingCount' | 'ratingSum'>;
}) {
  const { colors } = useAppTheme();
  if (!provider.ratingCount) return null;
  return (
    <Text
      accessibilityLabel={`التقييم ${(Number(provider.ratingSum) / provider.ratingCount).toFixed(1)} من 5، ${provider.ratingCount} تقييم`}
      style={{ ...typography.body, ...reviewText, color: colors.primaryDark }}
    >
      ★ {(Number(provider.ratingSum) / provider.ratingCount).toFixed(1)} ·{' '}
      {provider.ratingCount} تقييم
    </Text>
  );
}
export function ReviewButton({
  title,
  onPress,
  disabled = false,
  primary = false,
  quiet = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  quiet?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={{
        padding: quiet ? 6 : 12,
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: quiet
          ? 'transparent'
          : primary
            ? colors.actionBackground
            : colors.surfaceContainer,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          direction: 'rtl',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        {primary && (
          <MaterialCommunityIcons
            name="pencil-outline"
            size={23}
            color={colors.onPrimary}
          />
        )}
        <Text
          style={{
            ...typography.body,
            color: primary ? colors.onPrimary : colors.primaryDark,
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
      </View>
    </MotionPressable>
  );
}
