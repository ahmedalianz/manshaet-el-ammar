import {
  boundedBody,
  HttpError,
  id,
  type Store,
  type Doc,
} from './platform.ts';

const privatePath = (key: string) => `serviceReviews/${id(key)}`;
export async function reviewKey(serviceId: string, uid: string) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${serviceId}\0${uid}`),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
async function input(request: Request) {
  try {
    return JSON.parse(
      new TextDecoder().decode(await boundedBody(request, 8192)),
    );
  } catch {
    throw new HttpError(400, 'Invalid review');
  }
}
function validRevision(value: unknown) {
  if (!Number.isInteger(value) || Number(value) < 0)
    throw new HttpError(400, 'Invalid revision');
}
function rating(data: Doc) {
  if (
    !Number.isInteger(data.rating) ||
    data.rating < 1 ||
    data.rating > 5 ||
    typeof data.comment !== 'string' ||
    data.comment.trim().length > 1000
  )
    throw new HttpError(
      400,
      'Choose 1–5 stars and a comment up to 1000 characters',
    );
  return { rating: data.rating, comment: data.comment.trim() };
}
// Read all documents before writing; totals and public/private projections change together.
async function totals(
  store: Store,
  tx: string,
  writes: any[],
  serviceId: string,
  oldRating: number,
  nextRating: number,
) {
  const summary = await store.get(`reviewSummaries/${serviceId}`, tx);
  const provider = await store.get(`providers/${serviceId}`, tx);
  const archive = await store.get(`archivedProviders/${serviceId}`, tx);
  const ratingCount = Math.max(
    0,
    (summary?.ratingCount ?? 0) + (nextRating ? 1 : 0) - (oldRating ? 1 : 0),
  );
  const ratingSum = Math.max(
    0,
    (summary?.ratingSum ?? 0) + nextRating - oldRating,
  );
  const data = { ratingCount, ratingSum, ratingAverage: ratingCount ? ratingSum / ratingCount : 0 };
  writes.push(store.write(`reviewSummaries/${serviceId}`, data));
  if (provider) writes.push(store.write(`providers/${serviceId}`, data, true));
  if (archive)
    writes.push(store.write(`archivedProviders/${serviceId}`, data, true));
}
export async function removeReview(store: Store, key: string, uid?: string) {
  await store.transaction(async (tx, writes) => {
    const old = await store.get(privatePath(key), tx);
    if (!old) return;
    if (uid && old.authorId !== uid)
      throw new HttpError(403, 'Not your review');
    if (old.approved)
      await totals(store, tx, writes, old.serviceId, old.approved.rating, 0);
    writes.push(
      store.deleteWrite(`publishedReviews/${old.publicId}`),
      store.deleteWrite(privatePath(key)),
    );
  });
}
export async function cleanupReviews(
  store: Store,
  field: 'authorId' | 'serviceId',
  value: string,
) {
  // Bounded batches are retryable during existing account/service deletion flows.
  const reviews = await store.list(
    'serviceReviews',
    field,
    'EQUAL',
    value,
    undefined,
    3,
  );
  for (const review of reviews) await removeReview(store, review.id);
  if (reviews.length > 0)
    throw new HttpError(409, 'Review cleanup in progress; retry deletion');
}
export async function handleReview(
  request: Request,
  store: Store,
  user: { uid: string; admin: boolean; email?: string },
  serviceId?: string,
  key?: string,
) {
  if (serviceId) {
    id(serviceId);
    const ownKey = await reviewKey(serviceId, user.uid);
    if (request.method === 'GET')
      return { review: await store.get(privatePath(ownKey)) };
    if (request.method === 'DELETE') {
      await removeReview(store, ownKey, user.uid);
      return { ok: true };
    }
    if (request.method !== 'POST')
      throw new HttpError(405, 'Method not allowed');
    const body = await input(request);
    validRevision(body.revision);
    const pending = rating({ ...body, comment: body.comment ?? '' });
    await store.transaction(async (tx, writes) => {
      const provider = await store.get(`providers/${serviceId}`, tx);
      const profile = await store.get(`users/${user.uid}`, tx);
      const old = await store.get(privatePath(ownKey), tx);
      const serviceLock = await store.get(
        `reviewServiceLocks/${serviceId}`,
        tx,
      );
      const accountLock = await store.get(`reviewAccountLocks/${user.uid}`, tx);
      if (serviceLock || accountLock)
        throw new HttpError(409, 'Deletion in progress');
      if (!provider || provider.publicationStatus === 'unpublished')
        throw new HttpError(404, 'Service not available');
      if (provider.ownerId === user.uid)
        throw new HttpError(403, 'You cannot review your own service');
      if (
        old && old.revision === body.revision + 1 &&
        old.status === 'pending' &&
        old.pending?.rating === pending.rating &&
        old.pending?.comment === pending.comment
      )
        return;
      if ((old?.revision ?? 0) !== body.revision)
        throw new HttpError(409, 'Review changed; refresh and retry');
      if (
        old?.pending?.rating === pending.rating &&
        old?.pending?.comment === pending.comment &&
        old.status === 'pending'
      )
        return;
      const timestamp = new Date().toISOString();
      writes.push(
        store.write(privatePath(ownKey), {
          authorId: user.uid,
          authorName: profile?.name ?? profile?.displayName ?? '',
          authorEmail: user.email ?? '',
          serviceId,
          serviceName: provider.displayName ?? '',
          publicId: old?.publicId ?? crypto.randomUUID(),
          revision: body.revision + 1,
          status: 'pending',
          pending,
          approved: old?.approved ?? null,
          createdAt: old?.createdAt ?? timestamp,
          updatedAt: timestamp,
          reason: '',
        }),
      );
    });
    return { ok: true };
  }
  if (!user.admin) throw new HttpError(403, 'Admin required');
  if (!key || request.method !== 'POST')
    throw new HttpError(405, 'Method not allowed');
  const body = await input(request);
  validRevision(body.revision);
  if (!['approve', 'reject', 'remove'].includes(body.decision))
    throw new HttpError(400, 'Invalid decision');
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length > 1000 || (body.decision !== 'approve' && !reason))
    throw new HttpError(400, 'A reason is required');
  await store.transaction(async (tx, writes) => {
    const old = await store.get(privatePath(key!), tx);
    if (!old) throw new HttpError(404, 'Review not found');
    if (old.revision !== body.revision)
      throw new HttpError(409, 'Review changed; refresh and retry');
    if (old.lastDecision === body.decision && old.status !== 'pending') return;
    const provider = await store.get(`providers/${old.serviceId}`, tx);
    const serviceLock = await store.get(
      `reviewServiceLocks/${old.serviceId}`,
      tx,
    );
    const accountLock = await store.get(
      `reviewAccountLocks/${old.authorId}`,
      tx,
    );
    if (serviceLock || accountLock)
      throw new HttpError(409, 'Deletion in progress');
    if (body.decision !== 'remove' && old.status !== 'pending')
      throw new HttpError(409, 'Review already moderated');
    if (
      body.decision === 'approve' &&
      (!provider || provider.ownerId === old.authorId)
    )
      throw new HttpError(409, 'Service unavailable or author is owner');
    const approved =
      body.decision === 'approve'
        ? old.pending
        : body.decision === 'remove'
          ? null
          : old.approved;
    await totals(
      store,
      tx,
      writes,
      old.serviceId,
      old.approved?.rating ?? 0,
      approved?.rating ?? 0,
    );
    const timestamp = new Date().toISOString();
    if (approved && body.decision === 'approve')
      writes.push(
        store.write(`publishedReviews/${old.publicId}`, {
          serviceId: old.serviceId,
          rating: approved.rating,
          comment: approved.comment,
          publishedAt: timestamp,
        }),
      );
    if (!approved)
      writes.push(store.deleteWrite(`publishedReviews/${old.publicId}`));
    writes.push(
      store.write(privatePath(key!), {
        ...old,
        approved,
        status: body.decision === 'approve' ? 'approved' : 'rejected',
        reason,
        lastDecision: body.decision,
        reviewedBy: user.uid,
        reviewedAt: timestamp,
        updatedAt: timestamp,
      }),
    );
  });
  return { ok: true };
}
