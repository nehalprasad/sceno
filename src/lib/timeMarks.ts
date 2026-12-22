import type { Photo } from '@/services';

/** Photos are grouped at a mark every two hours: 10, 12, 2… */
export const STEP_H = 2;
export const STEP_MS = STEP_H * 3600000;
/** Empty marks are kept between photos up to this far apart (past midnight too); longer gaps jump straight on. */
const FILL_MAX = 12 * 3600000;

export type Mark = { at: Date; photos: Photo[] };

/** The even hour a photo belongs to: everything from 10:00 to 11:59 sits at the 10 mark. */
export function markOf(d: Date) {
  const m = new Date(d);
  m.setMinutes(0, 0, 0);
  m.setHours(m.getHours() - (m.getHours() % STEP_H));
  return m;
}

/** Marks always fall on the hour, so they read as "10 AM", "12 PM", "2 PM". */
export const hourLabel = (d: Date) => `${d.getHours() % 12 || 12} ${d.getHours() < 12 ? 'AM' : 'PM'}`;

const byTime = (a: Photo, b: Photo) => new Date(a.takenAt).getTime() - new Date(b.takenAt).getTime();

/** The photos in time order, one mark per two hours, with the empty marks between them kept so spacing reads as time. */
export function marks(photos: Photo[]): Mark[] {
  const out: Mark[] = [];
  for (const p of [...photos].sort(byTime)) {
    const at = markOf(new Date(p.takenAt));
    let last = out[out.length - 1];
    if (last && at.getTime() - last.at.getTime() <= FILL_MAX) {
      for (let next = last.at.getTime() + STEP_MS; next < at.getTime(); next += STEP_MS) out.push({ at: new Date(next), photos: [] });
      last = out[out.length - 1];
    }
    if (!last || last.at.getTime() !== at.getTime()) { last = { at, photos: [] }; out.push(last); }
    last.photos.push(p);
  }
  return out;
}

/** The photos taken in the two hours starting at `at`, in time order. */
export function photosAt(photos: Photo[], at: number) {
  return photos.filter((p) => markOf(new Date(p.takenAt)).getTime() === at).sort(byTime);
}
