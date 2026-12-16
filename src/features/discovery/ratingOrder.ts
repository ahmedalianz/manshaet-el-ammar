import type { ServiceProvider } from './types';
const count = (p: ServiceProvider) =>
  Number.isInteger(p.ratingCount) && Number(p.ratingCount) > 0
    ? Number(p.ratingCount)
    : 0;
export const averageRating = (p: ServiceProvider) =>
  count(p) && Number.isFinite(p.ratingSum) ? Number(p.ratingSum) / count(p) : 0;
/** Stable ties retain the existing publication/relevance order. */
export function compareProviderRatings(a: ServiceProvider, b: ServiceProvider) {
  return averageRating(b) - averageRating(a) || count(b) - count(a);
}
