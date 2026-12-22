/** Services for notifications, reports, uploads and settings. Mock-backed; Firebase swaps in via ./firebase. */
import { MOCK_NOW, photos, subEvents } from './data';
import type { Notice, Photo, PickedAsset, Prefs, UploadOpts } from '../types';

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

let notices: Notice[] = [];

let prefs: Prefs = { waUpdates: true, push: true, findMe: false, fullQuality: false, wifiOnly: false, othersDownload: true, muteDuringEvents: false };

export const inbox = {
  async list(): Promise<Notice[]> { await wait(); return notices; },
  async markAllRead() { notices = notices.map((n) => ({ ...n, read: true })); },
  async markRead(id: string) { notices = notices.map((n) => (n.id === id ? { ...n, read: true } : n)); },
  unreadCount: () => notices.filter((n) => !n.read).length,
};

export const moderation = {
  async report(celebrationId: string, photoId: string) { void celebrationId; await wait(); void photoId; },
};

export const uploads = {
  /** Uploads one asset into a sub-event. Firebase: Storage put + Firestore doc; Cloud Function makes thumbnails. */
  async put(celebrationId: string, a: PickedAsset, subEventId: string, by: { id: string; name: string }, opts?: UploadOpts): Promise<Photo> { void celebrationId;
    opts?.onProgress?.(0.5); await wait(350); opts?.onProgress?.(1);
    const s = subEvents.find((x) => x.id === subEventId);
    const p: Photo = { id: opts?.id ?? `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, subEventId, uri: a.uri, width: a.width, height: a.height,
      takenAt: a.takenAt ?? MOCK_NOW.toISOString(), uploadedBy: by, tags: ['candid'], hidden: false };
    photos.push(p);
    if (s) s.photoCount += 1;
    return p;
  },
  mine: async (celebrationId: string, userId: string): Promise<Photo[]> => { void celebrationId; return photos.filter((p) => p.uploadedBy.id === userId && !p.hidden); },
};

export const settings = {
  get: async () => prefs,
  set: async (patch: Partial<Prefs>) => { prefs = { ...prefs, ...patch }; return prefs; },
};
