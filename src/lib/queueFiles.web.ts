/**
 * Web: a picked photo is a blob: URL that lives as long as the tab. The queue runs only while the page is open,
 * so it isn't saved (a reloaded page would hold dead URLs that could never upload).
 */
export const queuePersists = false;

const kept = new Set<string>();
export function keepCopy(uri: string, _id: string): string { kept.add(uri); return uri; }
export function copyExists(uri: string): boolean { return kept.has(uri) || !uri.startsWith('blob:'); }
export function removeCopy(uri: string) {
  if (kept.delete(uri) && uri.startsWith('blob:')) { try { URL.revokeObjectURL(uri); } catch { /* already gone */ } }
}
