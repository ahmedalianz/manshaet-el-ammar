import { validPhotoDraft } from '../src/features/photos/draftValidation.web';
import { expect, it } from '@jest/globals';
import { persistentWebPhotoDraft } from '../src/features/web/photoDraftPersistence';
it('does not persist browser images or resurrect an expired local selection', () => {
  expect(
    persistentWebPhotoDraft({
      action: 'replace',
      localUri: 'blob:private',
      submissionId: 'attempt',
    }),
  ).toBeUndefined();
  expect(
    persistentWebPhotoDraft({
      action: 'replace',
      localUri: 'data:image/jpeg;base64,private',
      uploaded: true,
      candidateId: 'candidate',
    }),
  ).toBeUndefined();
  expect(persistentWebPhotoDraft({ action: 'remove' })).toEqual({
    action: 'remove',
  });
});

it('preserves uploaded candidate identity for idempotent retries without retaining a browser URL', () => {
  const restored = persistentWebPhotoDraft({
    action: 'replace',
    localUri: 'blob:expires',
    uploaded: true,
    candidateId: 'candidate',
    submissionId: 'attempt',
  });
  expect(restored).toEqual({
    action: 'replace',
    uploaded: true,
    candidateId: 'candidate',
    submissionId: 'attempt',
  });
  expect(validPhotoDraft(restored)).toBe(true);
  expect(validPhotoDraft({ ...restored, localUri: 'blob:private' })).toBe(
    false,
  );
  expect(
    validPhotoDraft({
      action: 'replace',
      uploaded: true,
      candidateId: '../bad',
      submissionId: 'attempt',
    }),
  ).toBe(false);
});
