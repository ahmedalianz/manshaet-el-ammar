import { expect, it } from '@jest/globals';
import { authErrorMessage, firebaseMessage } from '../src/features/auth/errors';

it.each(['resource-exhausted', 'firestore/resource-exhausted'])(
  'explains quota exhaustion for %s',
  (code) => {
    const error = Object.assign(new Error('Quota exceeded.'), { code });
    expect(firebaseMessage(error)).toBe(
      'حد الاستخدام اليومي اتجاوز، والعملية متوقفة مؤقتًا. تقدر تجرّب بكرة.',
    );
  },
);
it('keeps unrelated errors and Arabic business messages unchanged', () => {
  expect(authErrorMessage({ code: 'unknown' })).toBe(
    'حصلت مشكلة وإحنا بنكمّل. جرّب تاني.',
  );
  expect(authErrorMessage({ code: 'auth/too-many-requests' })).toBe(
    'محاولات كتير في وقت قصير. استنى شوية وحاول تاني.',
  );
  expect(firebaseMessage(new Error('في طلب أحدث للخدمة دي.'))).toBe(
    'في طلب أحدث للخدمة دي.',
  );
});
