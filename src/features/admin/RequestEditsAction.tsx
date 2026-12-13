import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFeedback } from '../../components/ui/Feedback';
import { useReducedMotion } from '../../components/ui/Motion';
import { useAppTheme } from '../../theme/ThemeProvider';
import { FormField } from '../provider/FormField';
import { ProviderAction, useProviderStyles } from '../provider/ProviderPage';
import { useProviderState } from '../provider/ProviderContext';

export function RequestEditsAction({
  target,
  onSent,
}: {
  target: { requestId: string } | { providerId: string };
  onSent?: () => void;
}) {
  const { requestEdits, adminBusy } = useProviderState();
  const { colors } = useAppTheme();
  const styles = useProviderStyles();
  const feedback = useFeedback();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const close = () => {
    if (!lock.current) setOpen(false);
  };
  const send = async () => {
    if (lock.current) return;
    if (!comment.trim() || comment.trim().length > 1000) {
      setError('اكتب ملاحظة واضحة لصاحب الخدمة، بحد أقصى ١٠٠٠ حرف.');
      return;
    }
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      await requestEdits(target, comment.trim());
      setOpen(false);
      setComment('');
      feedback.show(
        'تم إرسال طلب التعديل',
        'الملاحظة هتظهر لصاحب الخدمة في خدماتي.',
      );
      onSent?.();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'مش قادرين نبعت الملاحظة. جرّب تاني.',
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  return (
    <>
      <ProviderAction
        secondary
        title="طلب تعديل"
        disabled={Boolean(adminBusy) || saving}
        onPress={() => {
          setError('');
          setOpen(true);
        }}
      />
      <Modal
        visible={open}
        animationType={reduced ? 'none' : 'slide'}
        onRequestClose={close}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              accessibilityViewIsModal
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 20, gap: 16 }}
            >
              <Text accessibilityRole="header" style={styles.heading}>
                طلب تعديل من صاحب الخدمة
              </Text>
              <Text style={styles.body}>
                الملاحظة خاصة بين الإدارة وصاحب الخدمة. لو الخدمة منشورة هتفضل
                ظاهرة لحد مراجعة التعديلات.
              </Text>
              <FormField
                label="ملاحظة الإدارة"
                value={comment}
                editable={!saving}
                multiline
                maxLength={1000}
                placeholder="مثال: وضّح العنوان ورقم العمارة"
                onChangeText={(value) => {
                  setComment(value);
                  setError('');
                }}
                error={error}
              />
              <ProviderAction
                title={saving ? 'بنبعت الملاحظة…' : 'إرسال طلب التعديل'}
                disabled={saving || Boolean(adminBusy)}
                onPress={() => void send()}
              />
              <ProviderAction
                secondary
                title="رجوع"
                disabled={saving}
                onPress={close}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
