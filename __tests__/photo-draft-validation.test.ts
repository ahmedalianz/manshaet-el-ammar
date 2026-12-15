import { describe, expect, it } from '@jest/globals';
import { validPhotoDraft } from '../src/features/photos/draftValidation';

describe('photo draft boundary', () => {
  it('accepts a durable local candidate without credentials', () => {
    expect(
      validPhotoDraft({
        action: 'replace',
        localUri: 'file:///documents/service-photo-drafts/image.jpg',
        candidateId: 'candidate-123',
        uploaded: true,
      }),
    ).toBe(true);
  });
  it.each([
    { action: 'replace', localUri: 'https://attacker.example/image.jpg' },
    { action: 'replace', localUri: 'file:///documents/private.jpg' },
    {
      action: 'replace',
      localUri: 'file:///documents/service-photo-drafts/../private.jpg',
    },
    {
      action: 'replace',
      localUri: 'file:///documents/service-photo-drafts/%2e%2e/private.jpg',
    },
    { action: 'replace' },
    { action: 'keep', candidateId: '../other-owner' },
    { action: 'publish' },
  ])('rejects malformed or untrusted draft %j', (value) =>
    expect(validPhotoDraft(value)).toBe(false),
  );
});

it('retains three durable image paths and rejects excess, mismatched or unsafe paths', () => {
  const localUris = Array.from(
    { length: 3 },
    (_, index) => `file:///documents/service-photo-drafts/${index}.jpg`,
  );
  const draft = {
    action: 'replace',
    localUri: localUris[0],
    localUris,
    photoCount: 3,
  };
  expect(validPhotoDraft(draft)).toBe(true);
  expect(validPhotoDraft({ ...draft, photoCount: 2 })).toBe(false);
  expect(
    validPhotoDraft({ ...draft, localUris: [...localUris, localUris[0]] }),
  ).toBe(false);
  expect(
    validPhotoDraft({
      ...draft,
      localUris: [...localUris.slice(0, 2), 'file:///documents/private.jpg'],
    }),
  ).toBe(false);
});
