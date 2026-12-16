import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  handleReview,
  reviewKey,
  removeReview,
  cleanupReviews,
} from '../src/reviews.ts';
import { type Store, type Doc } from '../src/platform.ts';
class MemoryStore {
  docs: Record<string, Doc>;
  constructor(docs: Record<string, Doc> = {}) {
    this.docs = structuredClone(docs);
  }
  name(path: string) {
    return path;
  }
  async get(path: string) {
    return structuredClone(this.docs[path] ?? null);
  }
  write(path: string, data: Doc, merge = false) {
    return { path, data, merge };
  }
  deleteWrite(path: string) {
    return { delete: path };
  }
  async commit(writes: any[]) {
    for (const w of writes) {
      if (w.delete) delete this.docs[w.delete];
      else await this.put(w.path, w.data, w.merge);
    }
  }
  async put(path: string, data: Doc, merge = false) {
    this.docs[path] = merge ? { ...this.docs[path], ...data } : data;
  }
  async transaction<T>(fn: (tx: string, writes: any[]) => Promise<T>) {
    const writes: any[] = [];
    const result = await fn('test', writes);
    await this.commit(writes);
    return result;
  }
  async list(
    collection: string,
    field?: string,
    _op?: string,
    value?: unknown,
    cursor?: string,
    limit = 50,
  ) {
    return Object.entries(this.docs)
      .filter(
        ([path, d]) =>
          path.startsWith(collection + '/') &&
          !path.slice(collection.length + 1).includes('/') &&
          (!field ||
            field.split('.').reduce((v: any, k) => v?.[k], d) === value) &&
          (!cursor || path.split('/').at(-1)! > cursor),
      )
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, limit)
      .map(([path, d]) => ({
        id: path.split('/').at(-1),
        ...structuredClone(d),
      }));
  }
  asStore() {
    return this as unknown as Store;
  }
}

const owner = { uid: 'customer', admin: false };
const admin = { uid: 'admin', admin: true };
const request = (body: unknown) =>
  new Request('https://test', { method: 'POST', body: JSON.stringify(body) });
const submit = (
  db: MemoryStore,
  revision = 0,
  stars = 4,
  comment = 'تجربة جيدة',
) =>
  handleReview(
    request({ rating: stars, comment, revision }),
    db.asStore(),
    owner,
    'shop',
  );
const moderate = async (db: MemoryStore, decision: string, revision = 1) =>
  handleReview(
    request({ decision, revision, reason: 'moderated' }),
    db.asStore(),
    admin,
    undefined,
    await reviewKey('shop', 'customer'),
  );
const setup = () =>
  new MemoryStore({
    'providers/shop': { ownerId: 'provider', displayName: 'Shop' },
    'users/customer': { name: 'Private name', email: 'private@test.com' },
  });
test('review stays private until approved; public projection contains no identity', async () => {
  const db = setup();
  await submit(db);
  const key = await reviewKey('shop', 'customer');
  const row = db.docs['serviceReviews/' + key];
  assert.equal(row.status, 'pending');
  assert.equal(
    Object.keys(db.docs).filter((x) => x.startsWith('publishedReviews/'))
      .length,
    0,
  );
  await moderate(db, 'approve');
  assert.deepEqual(
    Object.keys(db.docs['publishedReviews/' + row.publicId]).sort(),
    ['comment', 'publishedAt', 'rating', 'serviceId'],
  );
  assert.equal(db.docs['providers/shop'].ratingCount, 1);
  assert.equal(db.docs['providers/shop'].ratingSum, 4);
  assert.equal(db.docs['providers/shop'].ratingAverage, 4);
  await moderate(db, 'approve');
  assert.equal(db.docs['providers/shop'].ratingCount, 1);
});
test('pending and rejected edits preserve approval, approved edit replaces its contribution', async () => {
  const db = setup();
  await submit(db);
  await moderate(db, 'approve');
  await submit(db, 1, 2, 'تعديل');
  assert.equal(db.docs['providers/shop'].ratingSum, 4);
  await moderate(db, 'reject', 2);
  assert.equal(db.docs['providers/shop'].ratingSum, 4);
  await submit(db, 2, 3);
  await moderate(db, 'approve', 3);
  assert.equal(db.docs['providers/shop'].ratingSum, 3);
  assert.equal(db.docs['providers/shop'].ratingAverage, 3);
  assert.equal(db.docs['providers/shop'].ratingCount, 1);
});
test('reject stale revisions, duplicate reviews, owners, invalid inputs and nonadmins', async () => {
  const db = setup();
  await submit(db);
  await submit(db); // A lost-response retry must not create a second review.
  assert.equal(
    db.docs['serviceReviews/' + (await reviewKey('shop', 'customer'))].revision,
    1,
  );
  await assert.rejects(submit(db, 1, 6));
  await assert.rejects(submit(db, 1, 3, 'x'.repeat(1001)));
  await assert.rejects(
    handleReview(
      request({ rating: 5, revision: 0 }),
      db.asStore(),
      { uid: 'provider', admin: false },
      'shop',
    ),
  );
  await assert.rejects(
    handleReview(
      request({ decision: 'approve', revision: 1 }),
      db.asStore(),
      owner,
      undefined,
      await reviewKey('shop', 'customer'),
    ),
  );
  await assert.rejects(moderate(db, 'approve', 0));
});
test('deletion and admin removal subtract totals once and remove public text', async () => {
  const db = setup();
  await submit(db);
  await moderate(db, 'approve');
  await moderate(db, 'remove');
  assert.equal(db.docs['providers/shop'].ratingCount, 0);
  await moderate(db, 'remove');
  assert.equal(db.docs['providers/shop'].ratingSum, 0);
  assert.equal(db.docs['providers/shop'].ratingAverage, 0);
  const key = await reviewKey('shop', 'customer');
  await assert.rejects(removeReview(db.asStore(), key, 'other'));
  await removeReview(db.asStore(), key, 'customer');
  await removeReview(db.asStore(), key, 'customer');
  assert.equal(db.docs['serviceReviews/' + key], undefined);
});
test('account cleanup removes approved reviews and blocks writes while deletion is locked', async () => {
  const db = setup();
  await submit(db);
  await moderate(db, 'approve');
  await assert.rejects(cleanupReviews(db.asStore(), 'authorId', 'customer'));
  await cleanupReviews(db.asStore(), 'authorId', 'customer');
  assert.equal(db.docs['providers/shop'].ratingCount, 0);
  db.docs['reviewAccountLocks/customer'] = { deleting: true };
  await assert.rejects(submit(db));
});
test('archived ratings update without a public provider and are retained for restoration', async () => {
  const db = setup();
  await submit(db);
  await moderate(db, 'approve');
  db.docs['archivedProviders/shop'] = { ...db.docs['providers/shop'] };
  delete db.docs['providers/shop'];
  await removeReview(
    db.asStore(),
    await reviewKey('shop', 'customer'),
    'customer',
  );
  assert.equal(db.docs['archivedProviders/shop'].ratingCount, 0);
});
