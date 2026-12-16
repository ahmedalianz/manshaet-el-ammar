import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deviceKey,
  dispatchPush,
  pushContent,
  registerPush,
} from '../src/push.ts';
import { type Store, type Env } from '../src/platform.ts';
class Memory {
  docs: Record<string, any> = {};
  get(path: string) {
    return Promise.resolve(this.docs[path] || null);
  }
  write(path: string, data: any, merge = false) {
    return { path, data, merge };
  }
  deleteWrite(path: string) {
    return { path, remove: true };
  }
  async commit(writes: any[]) {
    for (const w of writes) {
      if (w.remove) delete this.docs[w.path];
      else
        this.docs[w.path] = w.merge
          ? { ...this.docs[w.path], ...w.data }
          : w.data;
    }
  }
  async transaction(work: any) {
    const writes: any[] = [];
    const result = await work('tx', writes);
    await this.commit(writes);
    return result;
  }
  async list(
    collection: string,
    field: string,
    _op: string,
    value: unknown,
    _cursor?: string,
    limit = 20,
  ) {
    return Object.entries(this.docs)
      .filter(
        ([path, data]) =>
          path.startsWith(collection + '/') && data[field] === value,
      )
      .slice(0, limit)
      .map(([path, data]) => ({ id: path.split('/').at(-1), ...data }));
  }
  store() {
    return this as unknown as Store;
  }
}
const env = { PUSH_ENABLED: 'true' } as Env;
const token = 'ExpoPushToken[device-token]';
test('device registration is private, deduplicated and deletion checks the owner', async () => {
  const db = new Memory();
  const req = () =>
    new Request('https://api/v1/push/device', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  await registerPush(req(), db.store(), 'owner');
  const key = await deviceKey(token);
  assert.equal(db.docs['pushDevices/' + key].ownerId, 'owner');
  await registerPush(req(), db.store(), 'stranger', true);
  assert.ok(db.docs['pushDevices/' + key]);
  await registerPush(req(), db.store(), 'owner', true);
  assert.equal(db.docs['pushDevices/' + key], undefined);
  await assert.rejects(
    registerPush(
      new Request('https://api', {
        method: 'POST',
        body: JSON.stringify({ token: 'invalid' }),
      }),
      db.store(),
      'owner',
    ),
  );
});
test('sends a saved review to its owner only and does not resubmit an accepted event', async () => {
  const db = new Memory();
  const key = await deviceKey(token);
  db.docs['serviceRequests/request'] = {
    ownerId: 'owner',
    status: 'rejected',
    reviewedAt: '2026-12-14T10:00:00Z',
    serviceNotificationPending: true,
    correctionRequested: true,
    rejectionReason: 'PRIVATE COMMENT',
  };
  db.docs['pushDevices/' + key] = { ownerId: 'owner', token };
  db.docs['pushDevices/other'] = {
    ownerId: 'other',
    token: 'ExpoPushToken[other]',
  };
  const original = globalThis.fetch;
  const messages: any[] = [];
  globalThis.fetch = async (_url, init) => {
    messages.push(JSON.parse(init!.body as string));
    return Response.json({ data: { status: 'ok', id: 'receipt' } });
  };
  try {
    await dispatchPush(env, db.store());
    await dispatchPush(env, db.store());
    assert.equal(messages.length, 1);
    assert.equal(messages[0].to, token);
    assert.equal(messages[0].data.type, 'service-review');
    assert.ok(!JSON.stringify(messages).includes('PRIVATE COMMENT'));
    assert.equal(
      db.docs['serviceRequests/request'].serviceNotificationPending,
      false,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test('transient errors leave durable pending work and an active backoff prevents repeated sends', async () => {
  const db = new Memory();
  const key = await deviceKey(token);
  db.docs['pushDevices/' + key] = { ownerId: 'owner', token };
  db.docs['serviceRequests/request'] = {
    ownerId: 'owner',
    status: 'approved',
    reviewedAt: 'date',
    serviceNotificationPending: true,
  };
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('offline');
  };
  try {
    await dispatchPush(env, db.store());
    await dispatchPush(env, db.store());
    assert.equal(calls, 1);
    assert.equal(
      db.docs['serviceRequests/request'].serviceNotificationPending,
      true,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test('disabled delivery does not query the database and message copy separates photo decisions', async () => {
  await dispatchPush(
    { PUSH_ENABLED: 'false' } as Env,
    {
      list() {
        throw new Error('Unexpected read');
      },
    } as unknown as Store,
  );
  assert.match(
    pushContent({ photoReviewStatus: 'approved' }, true).title,
    /صورة/,
  );
});
test('dispatch bounds sends and leaves remaining owners queued', async () => {
  const db = new Memory();
  for (let i = 0; i < 5; i++) {
    db.docs[`serviceRequests/r${i}`] = {
      ownerId: `u${i}`,
      status: 'approved',
      reviewedAt: '2026-12-14',
      serviceNotificationPending: true,
    };
    db.docs[`pushDevices/d${i}`] = { ownerId: `u${i}`, token };
  }
  const original = globalThis.fetch;
  let sends = 0;
  globalThis.fetch = async () => {
    sends++;
    return Response.json({ data: { status: 'ok', id: `ticket${sends}` } });
  };
  try {
    await dispatchPush(env, db.store());
    assert.equal(sends, 3);
    assert.equal(
      db.docs['serviceRequests/r4'].serviceNotificationPending,
      true,
    );
    await dispatchPush(env, db.store());
    assert.equal(sends, 5);
    assert.equal(
      db.docs['serviceRequests/r4'].serviceNotificationPending,
      false,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test('registration migrates sound channel without breaking older clients', async () => {
  const db = new Memory();
  const request = (channelId?: string) =>
    new Request('https://api/v1/push/device', {
      method: 'POST',
      body: JSON.stringify({ token, channelId }),
    });
  await registerPush(request(), db.store(), 'owner');
  const path = `pushDevices/${await deviceKey(token)}`;
  assert.equal(db.docs[path].channelId, 'service-reviews');
  await registerPush(request('service-reviews-sound-v1'), db.store(), 'owner');
  assert.equal(db.docs[path].channelId, 'service-reviews-sound-v1');
  await assert.rejects(registerPush(request('unknown'), db.store(), 'owner'));
});
