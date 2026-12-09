import { doc, getDoc } from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { templateMeta } from '@/patrika/catalog';
import { buildPatrikaData } from '@/patrika/data';
import type { PublishedPatrika } from '@/patrika/published';
import { fb } from '../firebase';
import type { Patrika } from '../types';
import { events } from './index';

const url = (path: string) => getDownloadURL(ref(fb().storage, path)).catch(() => null);

export const patrika = {
  /** The Wedding's published Patrika, shaped for the engine, or null when none is published. */
  async published(weddingId: string): Promise<PublishedPatrika | null> {
    const snap = await getDoc(doc(fb().db, 'celebrations', weddingId, 'patrika', 'published'));
    if (!snap.exists()) return null;
    const p = snap.data() as Patrika;
    if (p.status !== 'published') return null;
    const [w, subs] = await Promise.all([events.get(weddingId), events.subEvents(weddingId)]);
    if (!w) return null;
    const photoUrls: Record<string, { url: string; crop: Patrika['photos'][string]['crop'] }> = {};
    await Promise.all(Object.entries(p.photos ?? {}).map(async ([slot, ph]) => {
      const u = await url(ph.path);
      if (u) photoUrls[slot] = { url: u, crop: ph.crop };
    }));
    const songUrl = p.song?.path ? await url(p.song.path) : null;
    const data = buildPatrikaData({
      wedding: { title: w.title, startsAt: w.startsAt },
      functions: subs.map((s) => ({ id: s.id, name: s.name, startsAt: s.startsAt, endsAt: s.endsAt, place: s.place, private: s.private, mapLink: s.mapLink, timeTbd: s.timeTbd })),
      slots: templateMeta(p.templateId).slots,
      photoUrls,
    });
    return { version: p.version, templateId: p.templateId, data, song: songUrl && p.song ? { url: songUrl, startSec: p.song.startSec } : null };
  },
};
