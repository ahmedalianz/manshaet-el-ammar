import { boundedBody, HttpError, id, type Env, Store } from './platform.ts';
const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;
export async function deviceKey(token: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}
export async function registerPush(
  request: Request,
  store: Store,
  uid: string,
  remove = false,
) {
  let body: { token?: unknown; channelId?: unknown };
  try {
    body = JSON.parse(
      new TextDecoder().decode(await boundedBody(request, 512)),
    );
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Invalid push registration');
  }
  if (
    typeof body.token !== 'string' ||
    body.token.length > 256 ||
    !TOKEN.test(body.token)
  )
    throw new HttpError(400, 'Invalid push token');
  if (
    body.channelId !== undefined &&
    !['service-reviews', 'service-reviews-sound-v1'].includes(
      body.channelId as string,
    )
  )
    throw new HttpError(400, 'Invalid notification channel');
  const channelId = body.channelId || 'service-reviews';
  const path = `pushDevices/${await deviceKey(body.token)}`;
  await store.transaction(async (tx, writes) => {
    const previous = await store.get(path, tx);
    if (remove) {
      if (previous?.ownerId === uid) writes.push(store.deleteWrite(path));
    } else if (previous?.ownerId !== uid || previous?.channelId !== channelId)
      writes.push(
        store.write(path, {
          ownerId: uid,
          token: body.token,
          platform: 'android',
          channelId,
          updatedAt: new Date().toISOString(),
        }),
      );
  });
  return { ok: true };
}
function query(
  store: Store,
  collectionId: string,
  field: string,
  value: unknown,
  limit = 20,
) {
  return store.list(collectionId, field, 'EQUAL', value, undefined, limit);
}
export function pushContent(data: Record<string, any>, photo: boolean) {
  const approved =
    (photo ? data.photoReviewStatus : data.status) === 'approved';
  return {
    title: photo
      ? approved
        ? 'صورة خدمتك اتقبلت'
        : 'صورة خدمتك محتاجة تعديل'
      : data.correctionRequested
        ? 'خدمتك محتاجة تعديل'
        : approved
          ? 'خدمتك اتقبلت 🎉'
          : 'راجع طلب خدمتك',
    body: 'افتح خدماتي عشان تشوف نتيجة المراجعة وملاحظات الإدارة.',
  };
}
export async function dispatchPush(env: Env, store: Store) {
  if (env.PUSH_ENABLED !== 'true') return;
  let remaining = 3;
  for (const photo of [false, true]) {
    const field = photo
      ? 'photoNotificationPending'
      : 'serviceNotificationPending';
    for (const item of await query(store, 'serviceRequests', field, true)) {
      if (
        !(photo ? item.photoReviewedAt : item.reviewedAt) ||
        !['approved', 'rejected'].includes(
          photo ? item.photoReviewStatus : item.status,
        )
      )
        continue;
      const stamp = photo ? item.photoReviewedAt : item.reviewedAt;
      const event = await deviceKey(`${item.id}:${photo}:${stamp}`);
      const devices = await query(
        store,
        'pushDevices',
        'ownerId',
        item.ownerId,
        100,
      );
      let complete = true;
      for (const device of devices) {
        if (remaining <= 0) {
          complete = false;
          break;
        }
        const path = `pushDeliveries/${event}_${id(device.id)}`;
        let claimed = false;
        await store.transaction(async (tx, writes) => {
          const previous = await store.get(path, tx);
          const binding = await store.get(`pushDevices/${device.id}`, tx);
          if (
            binding?.ownerId !== item.ownerId ||
            previous?.status === 'sent' ||
            previous?.status === 'failed'
          )
            return;
          if (previous?.leaseUntil > Date.now()) {
            complete = false;
            return;
          }
          if ((previous?.attempts || 0) >= 5) {
            writes.push(store.write(path, { status: 'failed' }, true));
            return;
          }
          claimed = true;
          writes.push(
            store.write(path, {
              status: 'sending',
              ownerId: item.ownerId,
              deviceId: device.id,
              attempts: (previous?.attempts || 0) + 1,
              leaseUntil: Date.now() + 120000,
            }),
          );
        });
        if (!claimed) continue;
        remaining--;
        try {
          const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(env.EXPO_ACCESS_TOKEN
                ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              to: device.token,
              ...pushContent(item, photo),
              channelId: device.channelId || 'service-reviews',
              sound: 'default',
              data: { type: 'service-review', eventId: event },
              ttl: 86400,
            }),
          });
          const payload = (await response.json()) as any;
          const ticket = Array.isArray(payload.data)
            ? payload.data[0]
            : payload.data;
          if (!response.ok || ticket?.status !== 'ok') {
            if (ticket?.details?.error === 'DeviceNotRegistered') {
              await store.transaction(async (tx, writes) => {
                const current = await store.get(`pushDevices/${device.id}`, tx);
                if (current?.ownerId === item.ownerId)
                  writes.push(store.deleteWrite(`pushDevices/${device.id}`));
                writes.push(store.write(path, { status: 'failed' }, true));
              });
            } else throw new Error('Push delivery unavailable');
          } else
            await store.commit([
              store.write(
                path,
                {
                  status: 'sent',
                  receiptId: ticket.id,
                  receiptPending: true,
                  acceptedAt: Date.now(),
                },
                true,
              ),
            ]);
        } catch {
          complete = false;
          await store.commit([
            store.write(
              path,
              { status: 'retry', leaseUntil: Date.now() + 60000 },
              true,
            ),
          ]);
        }
      }
      if (complete)
        await store.transaction(async (tx, writes) => {
          const current = await store.get(`serviceRequests/${item.id}`, tx);
          if (
            (photo ? current?.photoReviewedAt : current?.reviewedAt) === stamp
          )
            writes.push(
              store.write(
                `serviceRequests/${item.id}`,
                { [field]: false },
                true,
              ),
            );
        });
    }
  }
  for (const delivery of await query(
    store,
    'pushDeliveries',
    'receiptPending',
    true,
    3,
  )) {
    if (delivery.acceptedAt > Date.now() - 60000) continue;
    const response = await fetch(
      'https://exp.host/--/api/v2/push/getReceipts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.EXPO_ACCESS_TOKEN
            ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ ids: [delivery.receiptId] }),
      },
    );
    if (!response.ok) continue;
    const receipt = ((await response.json()) as any).data?.[delivery.receiptId];
    if (!receipt && delivery.acceptedAt > Date.now() - 86400000) continue;
    await store.transaction(async (tx, writes) => {
      writes.push(
        store.write(
          `pushDeliveries/${delivery.id}`,
          { receiptPending: false },
          true,
        ),
      );
      if (receipt?.details?.error === 'DeviceNotRegistered') {
        const current = await store.get(`pushDevices/${delivery.deviceId}`, tx);
        if (current?.ownerId === delivery.ownerId)
          writes.push(store.deleteWrite(`pushDevices/${delivery.deviceId}`));
      }
    });
  }
}
