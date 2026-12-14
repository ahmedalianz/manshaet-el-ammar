import { expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveDraft, readDraft } from '../src/features/local/drafts';
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('../src/features/photos/draftValidation', () =>
  jest.requireActual('../src/features/photos/draftValidation.web'),
);
it('restores text and the original attempt/candidate without serializing private image data', async () => {
  await saveDraft('web-owner', 'new', {
    values: {
      name: 'خدمة',
      categoryId: 'plumbing',
      serviceTitle: 'سباك',
      description: '',
      phone: '0132427470',
      address: 'عنوان',
    },
    step: 2,
    sameNumber: false,
    savedAt: new Date().toISOString(),
    submissionId: 'original-attempt',
    photoDraft: {
      action: 'replace',
      uploaded: true,
      candidateId: 'original-photo',
      submissionId: 'original-attempt',
      localUri: 'blob:expired',
    },
  });
  const restored = await readDraft('web-owner', 'new');
  expect(restored).toMatchObject({
    submissionId: 'original-attempt',
    photoDraft: {
      action: 'replace',
      uploaded: true,
      candidateId: 'original-photo',
      submissionId: 'original-attempt',
    },
  });
  expect(restored?.photoDraft).not.toHaveProperty('localUri');
  const keys = await AsyncStorage.getAllKeys();
  for (const key of keys)
    expect(await AsyncStorage.getItem(key)).not.toContain('blob:expired');
});
