import { cacheDirectory, deleteAsync, downloadAsync, EncodingType, readAsStringAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { zipStore } from '@/lib/zip';
import type { Photo } from '@/services';

// Base64 both ways: the legacy file system reads and writes binary files as base64 strings.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function fromB64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
    out[o++] = (n >> 16) & 255; if (clean[i + 2] !== undefined && o < out.length) out[o++] = (n >> 8) & 255; if (clean[i + 3] !== undefined && o < out.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}
function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return s;
}
/** Downloads one part's photos, zips them on the phone (nothing extra in the cloud), and opens the share sheet to save or send. */
export async function zipAndShare(fileBase: string, photos: Photo[], onProgress: (done: number, total: number) => void, cancelled: () => boolean): Promise<'done' | 'cancelled' | 'empty'> {
  if (!photos.length) return 'empty';
  const files: { name: string; data: Uint8Array }[] = [];
  for (let i = 0; i < photos.length; i++) {
    if (cancelled()) return 'cancelled';
    const tmp = `${cacheDirectory}zip-${photos[i].id.replace(/[^\w-]/g, '')}.jpg`;
    try {
      const r = await downloadAsync(photos[i].uri, tmp);
      if (r.status < 400) files.push({ name: `${String(i + 1).padStart(3, '0')}.jpg`, data: fromB64(await readAsStringAsync(tmp, { encoding: EncodingType.Base64 })) });
    } catch { /* skip a photo that fails; the rest still zip */ }
    await deleteAsync(tmp, { idempotent: true }).catch(() => {});
    onProgress(i + 1, photos.length);
  }
  if (cancelled()) return 'cancelled';
  const out = `${cacheDirectory}${fileBase.replace(/[^\w\- ]/g, '').trim().replace(/\s+/g, '-') || 'sceno'}.zip`;
  await writeAsStringAsync(out, toB64(zipStore(files)), { encoding: EncodingType.Base64 });
  await Sharing.shareAsync(out, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: fileBase });
  return 'done';
}
