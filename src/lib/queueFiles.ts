/** Where the upload queue keeps its own copy of each picked photo, so it survives restarts (phones). */
import { Directory, File, Paths } from 'expo-file-system';

/** Phones keep the queue across app restarts. */
export const queuePersists = true;

const dir = () => { const d = new Directory(Paths.document, 'upload-queue'); if (!d.exists) d.create({ intermediates: true }); return d; };

/** Copies a picked photo into the app's document folder and returns the copy's URI. */
export function keepCopy(uri: string, id: string): string {
  const ext = (uri.split('?')[0].match(/\.(\w{2,5})$/)?.[1] ?? 'jpg').toLowerCase();
  const dest = new File(dir(), `${id}.${ext}`);
  new File(uri).copy(dest);
  return dest.uri;
}
export function copyExists(uri: string): boolean { return new File(uri).exists; }
export function removeCopy(uri: string) { try { new File(uri).delete(); } catch { /* leftover file is harmless */ } }
