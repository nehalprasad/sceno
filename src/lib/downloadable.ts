import type { Photo } from '@/services';

export interface DlProgress { done: number; total: number; saved: number; skipped: number; failed: number }
export type DlResult = DlProgress & { status: 'done' | 'cancelled' | 'denied' };

/** Photos that Download all may save: visible, and the uploader allows it (your own always). */
export function downloadable(photos: Photo[], myId?: string) {
  return photos.filter((p) => !p.hidden && (!p.noDownload || p.uploadedBy.id === myId));
}
