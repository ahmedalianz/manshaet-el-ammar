import { expect, it } from '@jest/globals';
import {
  shouldSuggestStoreUpdate,
  STORE_UPDATE_SNOOZE_MS,
} from '../src/features/updates/storeUpdatePolicy';
it('only prompts installed older builds, not the current build or invalid version data', () => {
  expect(shouldSuggestStoreUpdate(8, 9, 0)).toBe(true);
  expect(shouldSuggestStoreUpdate(9, 9, 0)).toBe(false);
  expect(shouldSuggestStoreUpdate(9, 10, 0)).toBe(true);
  expect(shouldSuggestStoreUpdate(10, 9, 0)).toBe(false);
  expect(shouldSuggestStoreUpdate(NaN, 10, 0)).toBe(false);
  expect(shouldSuggestStoreUpdate(9, Infinity, 0)).toBe(false);
});
it('snoozes a version for a day and recovers from clock changes', () => {
  const now = 1700000000000;
  expect(shouldSuggestStoreUpdate(8, 9, now - 1000, now)).toBe(false);
  expect(
    shouldSuggestStoreUpdate(8, 9, now - STORE_UPDATE_SNOOZE_MS, now),
  ).toBe(true);
  expect(shouldSuggestStoreUpdate(8, 9, now + 1000, now)).toBe(true);
});
