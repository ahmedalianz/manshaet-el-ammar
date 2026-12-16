import { expect, it } from '@jest/globals';
import { PlayFlexibleUpdates } from '../src/features/updates/PlayFlexibleUpdates.android';
import { StoreUpdateBanner } from '../src/features/updates/StoreUpdateBanner';
import { requiredStoreVersion } from '../src/features/updates/requiredStoreRelease';
it('uses the same mandatory controller for the legacy flexible-update entry', () => {
  expect(PlayFlexibleUpdates).toBe(StoreUpdateBanner);
});
it.each([8, 10, 11])('gates native %s regardless of OTA runtime', (version) => {
  expect(requiredStoreVersion('unknown', version)).toBe(12);
});
it.each([12, 13, 14])(
  'never gates native %s using the shared runtime minimum',
  (version) => {
    expect(
      requiredStoreVersion('a4389664c2037c736db4c7baea090da6f55716ab', version),
    ).toBe(0);
  },
);
it('does not guess 11 versus 12 from their shared runtime without native metadata', () => {
  expect(requiredStoreVersion('a4389664c2037c736db4c7baea090da6f55716ab')).toBe(
    0,
  );
});
