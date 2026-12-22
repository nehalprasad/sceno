import type { DlProgress, DlResult } from '@/lib/downloadable';
import { zipPhotos } from '@/lib/webFiles';
import type { Photo } from '@/services';

export { downloadable, type DlProgress, type DlResult } from '@/lib/downloadable';

/**
 * Web: a browser has no gallery album, so the photos download as one "<album>.zip".
 * Nothing is skipped as "already saved": a browser can't tell whether an earlier zip is still on the computer.
 */
export async function saveAll(_cid: string, albumName: string, photos: Photo[], onProgress: (p: DlProgress) => void, cancelled: () => boolean): Promise<DlResult> {
  const p: DlProgress = { done: 0, total: photos.length, saved: 0, skipped: 0, failed: 0 };
  onProgress({ ...p });
  const r = await zipPhotos(albumName, photos, (done, failed) => { p.done = done; p.failed = failed; onProgress({ ...p }); }, cancelled);
  p.saved = r.saved;
  return { ...p, status: r.status };
}
