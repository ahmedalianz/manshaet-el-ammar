import type { PhotoDraft } from './api';

// Restored browser drafts contain server references, never expiring object URLs.
export function validPhotoDraft(value: unknown): value is PhotoDraft {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const draft = value as Record<string, unknown>;
  if (
    draft.localUris !== undefined ||
    (draft.photoCount !== undefined &&
      (!Number.isInteger(draft.photoCount) ||
        Number(draft.photoCount) < 1 ||
        Number(draft.photoCount) > 3))
  )
    return false;
  if (draft.action === 'keep' || draft.action === 'remove')
    return draft.localUri === undefined;
  return (
    draft.action === 'replace' &&
    draft.localUri === undefined &&
    draft.uploaded === true &&
    ['candidateId', 'submissionId'].every(
      (key) =>
        typeof draft[key] === 'string' &&
        /^[A-Za-z0-9_-]{1,128}$/.test(draft[key] as string),
    )
  );
}
