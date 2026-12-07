import {
  getDocsFromServer,
  limit,
  query,
  startAfter,
  type Query,
  type QueryDocumentSnapshot,
} from '@firebase/firestore';
import { readWithDeadline } from './network';

// Admin filters and counts need the complete result, not just the first page.
// Snapshot cursors also handle equal timestamps without skipping records.
export async function readAllQueryPages(base: Query) {
  const documents = new Map<string, QueryDocumentSnapshot>();
  let cursor: QueryDocumentSnapshot | undefined;
  for (;;) {
    const page = await readWithDeadline(
      getDocsFromServer(
        query(base, limit(100), ...(cursor ? [startAfter(cursor)] : [])),
      ),
    );
    for (const document of page.docs) documents.set(document.id, document);
    if (page.docs.length < 100) return { docs: [...documents.values()] };
    cursor = page.docs[page.docs.length - 1];
  }
}
