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
import { FormField } from './FormField';
import { ProviderAction, useProviderStyles } from './ProviderPage';
import { useProviderState } from './ProviderContext';

export function CorrectionReplyAction({
  requestId,
  adminNote,
}: {
  requestId: string;
  adminNote?: string;
}) {
  const { replyToAdmin } = useProviderState();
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
  async function send() {
    if (lock.current) return;
    if (!comment.trim() || comment.trim().length > 1000) {
      setError('اكتب ردك على الإدارة، بحد أقصى ١٠٠٠ حرف.');
      return;
    }
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      await replyToAdmin(requestId, comment.trim());
      setOpen(false);
      setComment('');
      feedback.show(
        'تم إرسال ردك',
        'ردك وبيانات الخدمة اتبعتوا للإدارة للمراجعة.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'مش قادرين نبعت ردك. جرّب تاني.',
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return (
    <>
      <ProviderAction
        secondary
        title="الرد على الإدارة بدون تعديل"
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
                الرد على ملاحظة الإدارة
              </Text>
              {adminNote ? (
                <Text style={styles.notice}>ملاحظة الإدارة: {adminNote}</Text>
              ) : null}
              <Text style={styles.body}>
                ممكن توضّح للإدارة سبب عدم تعديل البيانات، زي إن مفيش مواعيد عمل
                ثابتة. ردك خاص بينك وبين الإدارة ومش هيظهر للناس.
              </Text>
              <FormField
                label="ردك على الإدارة"
                value={comment}
                editable={!saving}
                multiline
                maxLength={1000}
                placeholder="مثال: مفيش مواعيد ثابتة، الشغل حسب الاتفاق بالتليفون"
                onChangeText={(value) => {
                  setComment(value);
                  setError('');
                }}
                error={error}
              />
              <Text style={styles.body}>
                بالإرسال، بتوافق على إعادة مراجعة ونشر بيانات الخدمة الحالية من
                غير تعديل.
              </Text>
              <ProviderAction
                title={saving ? 'بنبعت ردك…' : 'إرسال الرد للمراجعة'}
                disabled={saving}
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
