import type { PhotoDraft } from './api';
export function validPhotoDraft(value: unknown): value is PhotoDraft {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const draft = value as Record<string, unknown>;
  if (!['keep', 'replace', 'remove'].includes(String(draft.action)))
    return false;
  for (const key of ['candidateId', 'submissionId'])
    if (
      draft[key] !== undefined &&
      (typeof draft[key] !== 'string' ||
        !/^[A-Za-z0-9_-]{1,128}$/.test(draft[key] as string))
    )
      return false;
  if (
    draft.needsCleanup !== undefined &&
    typeof draft.needsCleanup !== 'boolean'
  )
    return false;
  if (draft.uploaded !== undefined && typeof draft.uploaded !== 'boolean')
    return false;
  if (
    draft.localUri !== undefined &&
    (typeof draft.localUri !== 'string' ||
      !draft.localUri.startsWith('file://') ||
      !draft.localUri.includes('/service-photo-drafts/') ||
      /\.\.|%2e/i.test(draft.localUri))
  )
    return false;
  if (
    draft.photoCount !== undefined &&
    (!Number.isInteger(draft.photoCount) ||
      Number(draft.photoCount) < 1 ||
      Number(draft.photoCount) > 3)
  )
    return false;
  if (draft.localUris !== undefined) {
    if (
      draft.action !== 'replace' ||
      !Array.isArray(draft.localUris) ||
      draft.localUris.length < 1 ||
      draft.localUris.length > 3 ||
      new Set(draft.localUris).size !== draft.localUris.length ||
      draft.localUri !== draft.localUris[0] ||
      (draft.photoCount !== undefined &&
        draft.photoCount !== draft.localUris.length)
    )
      return false;
    if (
      !draft.localUris.every(
        (uri) =>
          typeof uri === 'string' &&
          uri.startsWith('file://') &&
          uri.includes('/service-photo-drafts/') &&
          !/\.\.|%2e/i.test(uri),
      )
    )
      return false;
  } else if (draft.photoCount !== undefined && draft.photoCount !== 1)
    return false;
  return draft.action !== 'replace' || typeof draft.localUri === 'string';
}
