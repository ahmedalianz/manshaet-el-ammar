import { expect, it } from '@jest/globals';
import { compareProviderRatings } from '../src/features/discovery/ratingOrder';
import { searchProviders } from '../src/features/discovery/search';
import type { ServiceProvider } from '../src/features/discovery/types';
const make = (id: string, ratingCount = 0, ratingSum = 0) =>
  ({
    id,
    ratingCount,
    ratingSum,
    name: 'سباك',
    serviceTitle: 'سباك',
    description: '',
    address: '',
    categoryId: 'plumbing',
    status: 'approved',
    publicationStatus: 'published',
  }) as ServiceProvider;
it('puts rated services first, highest average first, then most approved reviews', () => {
  const rows = [
    make('unrated'),
    make('many-low', 10, 30),
    make('few-high', 1, 5),
    make('many-high', 4, 20),
  ];
  expect(rows.sort(compareProviderRatings).map((p) => p.id)).toEqual([
    'many-high',
    'few-high',
    'many-low',
    'unrated',
  ]);
});
it('preserves stable ties and ranks matching search results by approved rating', () => {
  const rows = [make('first'), make('rated', 2, 9), make('last')];
  expect(searchProviders('سباك', undefined, rows).map((p) => p.id)).toEqual([
    'rated',
    'first',
    'last',
  ]);
});
