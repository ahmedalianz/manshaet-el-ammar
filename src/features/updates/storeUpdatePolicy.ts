export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.ahmedalianz.manshaetelammar';
export const STORE_UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
export function shouldSuggestStoreUpdate(
  installed: number,
  latest: number,
  dismissedAt: number,
  now = Date.now(),
) {
  return (
    Number.isInteger(installed) &&
    installed > 0 &&
    Number.isInteger(latest) &&
    latest > installed &&
    (!dismissedAt ||
      now < dismissedAt ||
      now - dismissedAt >= STORE_UPDATE_SNOOZE_MS)
  );
}
