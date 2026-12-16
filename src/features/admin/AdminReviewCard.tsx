import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MotionPressable } from '../../components/ui/Motion';
import { useAppTheme, useThemedStyles } from '../../theme/ThemeProvider';
import type { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import type { Review } from '../reviews/ServiceReviews';
import { ReviewStars } from '../reviews/ReviewPresentation';
import { isolateReviewValue, reviewText } from '../reviews/ReviewUi';
import { reviewRequest } from '../reviews/api';

export function reviewStatusLabel(review: Review) {
  if (review.status === 'pending')
    return review.approved ? 'تعديل قيد المراجعة' : 'قيد المراجعة';
  if (review.status === 'approved') return 'منشور';
  return review.approved ? 'تعديل مرفوض' : 'مرفوض / محذوف';
}
function StatusBadge({ review }: { review: Review }) {
  const { colors } = useAppTheme();
  const pending = review.status === 'pending';
  const approved = review.status === 'approved';
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        backgroundColor: pending
          ? colors.pendingBackground
          : approved
            ? colors.publishedBackground
            : colors.errorContainer,
      }}
    >
      <Text
        style={{
          ...typography.caption,
          ...reviewText,
          color: pending
            ? colors.warning
            : approved
              ? colors.success
              : colors.error,
        }}
      >
        {reviewStatusLabel(review)}
      </Text>
    </View>
  );
}
function ReviewDate({ value }: { value?: string }) {
  const styles = useThemedStyles(createStyles);
  if (!value || Number.isNaN(new Date(value).getTime())) return null;
  return (
    <Text style={styles.caption}>
      {new Date(value).toLocaleDateString('ar-EG', {
        timeZone: 'Africa/Cairo',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}
    </Text>
  );
}
function Comment({
  text,
  preview = false,
}: {
  text: string;
  preview?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Text
      selectable={!preview}
      numberOfLines={preview ? 3 : undefined}
      style={text.trim() ? styles.body : styles.caption}
    >
      {text.trim() || 'تقييم بالنجوم فقط'}
    </Text>
  );
}
function Action({
  title,
  onPress,
  disabled,
  primary,
  danger,
  quiet,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  quiet?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        padding: 10,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: disabled ? 0.5 : 1,
        backgroundColor: quiet
          ? 'transparent'
          : primary
            ? colors.actionBackground
            : danger
              ? colors.errorContainer
              : colors.surfaceContainer,
      }}
    >
      <Text
        style={{
          ...typography.label,
          textAlign: 'center',
          color: primary
            ? colors.onPrimary
            : danger
              ? colors.error
              : colors.primaryDark,
        }}
      >
        {title}
      </Text>
    </MotionPressable>
  );
}

export function AdminReviewCard({
  review,
  onOpen,
}: {
  review: Review;
  onOpen: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <StatusBadge review={review} />
        <ReviewDate value={review.updatedAt} />
      </View>
      <Text style={styles.title}>{review.serviceName || 'خدمة بدون اسم'}</Text>
      <View style={styles.ratingRow}>
        <ReviewStars rating={review.pending.rating} size={20} />
        <Text style={styles.caption}>{review.pending.rating} / 5</Text>
      </View>
      <Comment text={review.pending.comment} preview />
      <View style={[styles.row, styles.divider]}>
        <View style={[styles.ratingRow, { flex: 1 }]}>
          <MaterialCommunityIcons
            name="account-circle-outline"
            size={20}
            color={colors.muted}
          />
          <Text style={[styles.caption, { flex: 1 }]}>
            {review.authorName || 'بدون اسم'}
          </Text>
        </View>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={`مراجعة تقييم ${review.serviceName}`}
          onPress={onOpen}
          style={styles.openAction}
        >
          <Text style={styles.link}>
            {review.status === 'pending' ? 'مراجعة التقييم' : 'عرض التفاصيل'}
          </Text>
          <MaterialCommunityIcons
            name="chevron-left"
            size={20}
            color={colors.primaryDark}
          />
        </MotionPressable>
      </View>
    </View>
  );
}

/** Lives outside the virtualized list so drafts and in-flight decisions survive scrolling. */
export function AdminReviewDialog({
  review,
  onClose,
  onDone,
}: {
  review: Review;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [privateOpen, setPrivateOpen] = useState(false);
  const [action, setAction] = useState<'reject' | 'remove' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const finish = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await onDone();
    } catch {
      setError('تم حفظ القرار، لكن تعذر تحديث القائمة. حاول تحديثها.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const decide = async (decision: 'approve' | 'reject' | 'remove') => {
    if (inFlight.current || saved || (decision !== 'approve' && !reason.trim()))
      return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    let stored = false;
    try {
      await reviewRequest(`/v1/reviews/${review.id}`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          revision: review.revision,
          reason: decision === 'approve' ? '' : reason.trim(),
        }),
      });
      stored = true;
      setSaved(true);
      await onDone();
    } catch (cause) {
      setError(
        stored
          ? 'تم حفظ القرار، لكن تعذر تحديث القائمة. حاول تحديثها.'
          : cause instanceof Error
            ? cause.message
            : 'تعذر حفظ القرار',
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SafeAreaView style={styles.modalBackdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <View style={[styles.row, styles.dialogHeader]}>
            <Text
              accessibilityRole="header"
              style={[styles.title, { flex: 1 }]}
            >
              مراجعة التقييم
            </Text>
            <Action title="إغلاق" quiet disabled={busy} onPress={onClose} />
          </View>
          <ScrollView
            contentContainerStyle={styles.dialogContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.row}>
              <StatusBadge review={review} />
              <ReviewDate value={review.updatedAt} />
            </View>
            <Text style={styles.title}>
              {review.serviceName || 'خدمة بدون اسم'}
            </Text>
            <View style={styles.ratingRow}>
              <ReviewStars rating={review.pending.rating} size={25} />
              <Text style={styles.link}>{review.pending.rating} / 5</Text>
            </View>
            <Comment text={review.pending.comment} />
            <Action
              title="فتح صفحة الخدمة"
              quiet
              onPress={() => {
                if (!busy) {
                  onClose();
                  router.push({
                    pathname: '/admin/service/[id]',
                    params: { id: review.serviceId },
                  });
                }
              }}
              disabled={busy}
            />
            {review.approved && review.status !== 'approved' && (
              <View style={styles.inset}>
                <Text style={styles.link}>التقييم المنشور حاليًا</Text>
                <ReviewStars rating={review.approved.rating} size={18} />
                <Comment text={review.approved.comment} />
                <Text style={styles.caption}>
                  رفض التعديل يخلّي التقييم السابق منشور.
                </Text>
              </View>
            )}
            <View style={styles.inset}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="بيانات الكاتب الخاصة"
                accessibilityState={{ expanded: privateOpen }}
                onPress={() => setPrivateOpen((open) => !open)}
                style={styles.row}
              >
                <View style={[styles.ratingRow, { flex: 1 }]}>
                  <MaterialCommunityIcons
                    name="shield-account-outline"
                    size={22}
                    color={colors.primaryDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.link}>
                      {review.authorName || 'بدون اسم'}
                    </Text>
                    <Text style={styles.caption}>هوية خاصة • للإدارة فقط</Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name={privateOpen ? 'chevron-up' : 'chevron-down'}
                  size={22}
                  color={colors.primaryDark}
                />
              </MotionPressable>
              {privateOpen && (
                <View style={{ gap: 8 }}>
                  {!!review.authorEmail && (
                    <Text selectable style={styles.body}>
                      {isolateReviewValue(review.authorEmail)}
                    </Text>
                  )}
                  <Text selectable style={styles.caption}>
                    معرّف الكاتب: {isolateReviewValue(review.authorId)}
                  </Text>
                  <Text selectable style={styles.caption}>
                    معرّف الخدمة: {isolateReviewValue(review.serviceId)}
                  </Text>
                </View>
              )}
            </View>
            {!!review.reason && (
              <View style={styles.inset}>
                <Text style={styles.link}>سبب القرار السابق</Text>
                <Text selectable style={styles.body}>
                  {review.reason}
                </Text>
              </View>
            )}
            {saved ? (
              <Action
                title="تحديث القائمة"
                disabled={busy}
                onPress={() => void finish()}
              />
            ) : action ? (
              <View style={styles.reasonPanel}>
                <Text style={styles.title}>
                  {action === 'reject'
                    ? 'سبب رفض التقييم'
                    : 'سبب إزالة التقييم المنشور'}
                </Text>
                <TextInput
                  accessibilityLabel="سبب القرار"
                  value={reason}
                  onChangeText={setReason}
                  maxLength={1000}
                  multiline
                  editable={!busy}
                  placeholder="اكتب سبب واضح لصاحب التقييم…"
                  placeholderTextColor={colors.placeholder}
                  style={styles.input}
                />
                <Text style={styles.caption}>
                  السبب بيظهر لصاحب التقييم فقط.
                </Text>
                <Action
                  title={action === 'reject' ? 'تأكيد الرفض' : 'تأكيد الإزالة'}
                  danger
                  disabled={busy || !reason.trim()}
                  onPress={() => void decide(action)}
                />
                <Action
                  title="إلغاء"
                  quiet
                  disabled={busy}
                  onPress={() => {
                    setAction(null);
                    setReason('');
                    setError('');
                  }}
                />
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {review.status === 'pending' && (
                  <View style={styles.actions}>
                    <View style={styles.actionItem}>
                      <Action
                        title="الموافقة والنشر"
                        primary
                        disabled={busy}
                        onPress={() => void decide('approve')}
                      />
                    </View>
                    <View style={styles.actionItem}>
                      <Action
                        title="رفض التقييم"
                        danger
                        disabled={busy}
                        onPress={() => setAction('reject')}
                      />
                    </View>
                  </View>
                )}
                {!!review.approved && (
                  <Action
                    title="إزالة التقييم المنشور"
                    danger
                    quiet
                    disabled={busy}
                    onPress={() => setAction('remove')}
                  />
                )}
              </View>
            )}
            {busy && (
              <ActivityIndicator
                accessibilityLabel="جاري حفظ القرار"
                color={colors.primary}
              />
            )}
            {!!error && (
              <Text
                accessibilityRole="alert"
                style={[styles.body, { color: colors.error }]}
              >
                {error}
              </Text>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
    },
    row: {
      flexDirection: 'row',
      direction: 'rtl',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    ratingRow: {
      flexDirection: 'row',
      direction: 'rtl',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      ...typography.sectionTitle,
      ...reviewText,
      color: colors.textPrimary,
    },
    body: { ...typography.body, ...reviewText, color: colors.textPrimary },
    caption: {
      ...typography.caption,
      ...reviewText,
      color: colors.textSecondary,
    },
    link: { ...typography.label, ...reviewText, color: colors.primaryDark },
    divider: { borderTopWidth: 1, borderColor: colors.divider, paddingTop: 6 },
    openAction: {
      minHeight: 48,
      flexDirection: 'row',
      direction: 'rtl',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 6,
      flexShrink: 1,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    dialog: {
      width: '100%',
      maxWidth: 560,
      maxHeight: '94%',
      backgroundColor: colors.surface,
      borderRadius: 24,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
    },
    dialogHeader: {
      paddingHorizontal: 18,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderColor: colors.divider,
    },
    dialogContent: { padding: 18, gap: 16 },
    inset: {
      padding: 12,
      gap: 10,
      borderRadius: 16,
      backgroundColor: colors.surfaceLow,
    },
    reasonPanel: {
      gap: 10,
      paddingTop: 12,
      borderTopWidth: 1,
      borderColor: colors.divider,
    },
    input: {
      ...typography.body,
      ...reviewText,
      textAlignVertical: 'top',
      color: colors.textPrimary,
      minHeight: 100,
      padding: 12,
      borderWidth: 1,
      borderRadius: 14,
      borderColor: colors.inputBorder,
      backgroundColor: colors.inputBackground,
    },
    actions: {
      flexDirection: 'row',
      direction: 'rtl',
      gap: 10,
      flexWrap: 'wrap',
    },
    actionItem: { flexGrow: 1, flexBasis: 145 },
  });
