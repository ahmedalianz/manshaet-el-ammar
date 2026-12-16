// Run before releasing the rating-ordered list query. Defaults to a read-only preview.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { getGlobalDefaultAccount } = require('firebase-tools/lib/auth');
const { requireAuth } = require('firebase-tools/lib/requireAuth');
const { Client } = require('firebase-tools/lib/apiv2');
const project = 'manshyat-amar';
const account = getGlobalDefaultAccount();
if (!account) throw new Error('Firebase CLI login required');
await requireAuth({ project, user: account.user, tokens: account.tokens });
const client = new Client({
  urlPrefix: 'https://firestore.googleapis.com',
  apiVersion: 'v1',
});
const apply = process.argv.includes('--apply');
let changed = 0;
for (const collection of ['providers', 'archivedProviders']) {
  let pageToken;
  do {
    const result = await client.request({
      method: 'GET',
      path: `projects/${project}/databases/(default)/documents/${collection}`,
      queryParams: { pageSize: 100, ...(pageToken ? { pageToken } : {}) },
    });
    for (let doc of result.body.documents ?? []) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const count = Number(doc.fields?.ratingCount?.integerValue ?? 0);
        const sum = Number(
          doc.fields?.ratingSum?.integerValue ??
            doc.fields?.ratingSum?.doubleValue ??
            0,
        );
        const average = count ? sum / count : 0;
        const oldAverage = Number(
          doc.fields?.ratingAverage?.doubleValue ??
            doc.fields?.ratingAverage?.integerValue ??
            -1,
        );
        if (
          oldAverage === average &&
          doc.fields.ratingCount &&
          doc.fields.ratingSum
        )
          break;
        if (!apply) {
          changed++;
          break;
        }
        try {
          await client.request({
            method: 'POST',
            path: `projects/${project}/databases/(default)/documents:commit`,
            body: {
              writes: [
                {
                  update: {
                    name: doc.name,
                    fields: {
                      ratingAverage: { doubleValue: average },
                      ratingCount: { integerValue: String(count) },
                      ratingSum: { integerValue: String(sum) },
                    },
                  },
                  updateMask: {
                    fieldPaths: ['ratingAverage', 'ratingCount', 'ratingSum'],
                  },
                  currentDocument: { updateTime: doc.updateTime },
                },
              ],
            },
          });
          changed++;
          break;
        } catch (error) {
          if (
            attempt === 4 ||
            ![409, 412].includes(
              error.status ?? error.context?.response?.statusCode,
            )
          )
            throw error;
          doc = (await client.request({ method: 'GET', path: doc.name })).body;
        }
      }
    }
    pageToken = result.body.nextPageToken;
  } while (pageToken);
}
console.log(
  `${apply ? 'Updated' : 'Would update'} ${changed} services; no service text or approval state changes.`,
);
