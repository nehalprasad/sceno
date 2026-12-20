/** Browser-only helpers for getting photos onto the computer. Imported only by *.web.ts(x) files. */
import { zipStore } from '@/lib/zip';
import type { Photo } from '@/services';

export async function fetchBytes(url: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** A safe file name: letters, digits, dashes and spaces only. */
export function fileName(base: string, ext: string) {
  return `${base.replace(/[^\p{L}\p{N}\- ]/gu, '').trim().replace(/\s+/g, '-') || 'sceno'}.${ext}`;
}

/** Hands a file to the browser's own download. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Saves one file from a URL (remote, blob: or data:) under the given name. */
export async function saveUrl(url: string, name: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  saveBlob(await r.blob(), name);
}

/**
 * Fetches the photos one at a time and downloads them as a single zip: browsers block a page that starts
 * dozens of separate downloads. Photos that fail to fetch are counted and skipped.
 */
export async function zipPhotos(base: string, photos: Photo[], onProgress: (done: number, failed: number) => void, cancelled: () => boolean) {
  const files: { name: string; data: Uint8Array }[] = [];
  let failed = 0;
  for (let i = 0; i < photos.length; i++) {
    if (cancelled()) return { status: 'cancelled' as const, saved: files.length, failed };
    try { files.push({ name: `${String(i + 1).padStart(3, '0')}.jpg`, data: await fetchBytes(photos[i].uri) }); } catch { failed++; }
    onProgress(i + 1, failed);
  }
  if (cancelled()) return { status: 'cancelled' as const, saved: files.length, failed };
  if (files.length) saveBlob(new Blob([zipStore(files) as BlobPart], { type: 'application/zip' }), fileName(base, 'zip'));
  return { status: 'done' as const, saved: files.length, failed };
}
