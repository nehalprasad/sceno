import { zipPhotos } from '@/lib/webFiles';
import type { Photo } from '@/services';

/** Web: same as the phone, but the zip goes to the browser's downloads instead of the share sheet. */
export async function zipAndShare(fileBase: string, photos: Photo[], onProgress: (done: number, total: number) => void, cancelled: () => boolean): Promise<'done' | 'cancelled' | 'empty'> {
  if (!photos.length) return 'empty';
  const r = await zipPhotos(fileBase, photos, (done) => onProgress(done, photos.length), cancelled);
  return r.status;
}
