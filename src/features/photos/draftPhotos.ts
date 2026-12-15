import type { PhotoDraft } from './api';
export function photoDraftUris(draft?: PhotoDraft): string[] {
  return draft?.localUris ?? (draft?.localUri ? [draft.localUri] : []);
}
