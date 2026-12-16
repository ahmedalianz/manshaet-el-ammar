import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { ServiceRequest } from '../provider/types';
import type { ThemeColors } from '../../theme/colors';
import { useAppTheme, useThemedStyles } from '../../theme/ThemeProvider';
import { typography } from '../../theme/typography';

export function ProviderReplyPreview({ reply }: { reply?: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  if (!reply?.trim()) return null;
  return (
    <View style={styles.preview}>
      <View style={styles.heading}>
        <MaterialCommunityIcons
          name="message-reply-text-outline"
          size={22}
          color={colors.primaryDark}
        />
        <Text style={styles.title}>رد من صاحب الخدمة</Text>
      </View>
      <Text style={styles.caption}>رد بدون تعديل البيانات</Text>
      <Text numberOfLines={2} style={styles.body}>
        {reply.trim()}
      </Text>
    </View>
  );
}

export function ProviderReplyThread({
  request,
}: {
  request: Pick<ServiceRequest, 'providerReply' | 'adminNote'>;
}) {
  const styles = useThemedStyles(createStyles);
  if (!request.providerReply?.trim()) return null;
  return (
    <View testID="provider-reply-thread" style={styles.thread}>
      <Text accessibilityRole="header" style={styles.title}>
        رد على ملاحظتك
      </Text>
      <Text style={styles.caption}>رد بدون تعديل البيانات</Text>
      <View style={styles.note}>
        <Text style={styles.label}>ملاحظة الإدارة الأصلية</Text>
        <Text selectable style={styles.body}>
          {request.adminNote?.trim() || 'ملاحظة الإدارة الأصلية غير متاحة.'}
        </Text>
      </View>
      <View style={styles.preview}>
        <Text style={styles.label}>رد صاحب الخدمة</Text>
        <Text selectable style={styles.body}>
          {request.providerReply.trim()}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    thread: {
      borderWidth: 1,
      borderColor: colors.accent,
      borderRadius: 18,
      padding: 12,
      gap: 8,
      backgroundColor: colors.surface,
    },
    preview: {
      backgroundColor: colors.surfaceContainer,
      borderRadius: 12,
      padding: 12,
      gap: 3,
    },
    note: {
      backgroundColor: colors.surfaceLow,
      borderRadius: 12,
      padding: 12,
      gap: 3,
    },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: {
      ...typography.title,
      color: colors.primaryDark,
      textAlign: 'auto',
      writingDirection: 'rtl',
      flexShrink: 1,
    },
    label: {
      ...typography.label,
      color: colors.primaryDark,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
    caption: {
      ...typography.caption,
      color: colors.muted,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
    body: {
      ...typography.body,
      color: colors.textPrimary,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
  });
