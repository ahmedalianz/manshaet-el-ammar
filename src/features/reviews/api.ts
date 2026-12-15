import { auth } from '../../lib/firebase/auth';
import { getPhotoApiUrl } from '../photos/api';
export async function reviewRequest<T = { ok: boolean }>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const base = getPhotoApiUrl();
  if (!base || !auth?.currentUser)
    throw new Error('سجّل دخولك عشان تقدر تقيّم الخدمة.');
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
    },
  });
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'اختار من ١ إلى ٥ نجوم، وتعليق بحد أقصى ١٠٠٠ حرف.',
      401: 'جلستك انتهت. سجّل دخولك تاني.',
      403: 'مش مسموح بالخطوة دي. مقدّم الخدمة ما يقدرش يقيّم خدمته.',
      404: 'الخدمة أو التقييم مش متاح حاليًا.',
      409: 'التقييم اتغيّر. حدّث الصفحة وجرّب تاني.',
    };
    throw new Error(
      messages[response.status] ?? 'مش قادرين نحفظ التقييم دلوقتي. جرّب تاني.',
    );
  }
  return response.json() as Promise<T>;
}
