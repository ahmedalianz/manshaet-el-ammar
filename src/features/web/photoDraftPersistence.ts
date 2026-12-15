import type { PhotoDraft } from '../photos/api';

// Browser object URLs expire on reload. Keep the submission ID in the parent
// draft, but never serialize selected images, object URLs or base64 payloads.
export function persistentWebPhotoDraft(
  photo?: PhotoDraft,
): PhotoDraft | undefined {
  if (
    photo?.action === 'replace' &&
    photo.uploaded &&
    photo.candidateId &&
    photo.submissionId
  )
    return {
      action: 'replace',
      uploaded: true,
      candidateId: photo.candidateId,
      submissionId: photo.submissionId,
      ...(photo.photoCount ? { photoCount: photo.photoCount } : {}),
    };
  return photo?.action === 'remove' || photo?.action === 'keep'
    ? { action: photo.action }
    : undefined;
}
