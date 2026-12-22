/** Rules the Representative website shows, kept apart from Firebase so they can be tested. */

export type WeddingStatus = 'upcoming' | 'live' | 'done';
export const STATUS_LABEL: Record<WeddingStatus, string> = { upcoming: 'Upcoming', live: 'Happening now', done: 'Done' };

export function weddingStatus(startsAt: Date, endsAt: Date, now = new Date()): WeddingStatus {
  if (now < startsAt) return 'upcoming';
  return now <= endsAt ? 'live' : 'done';
}

const IST = 'Asia/Kolkata';
const part = (dt: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: IST, ...o }).format(dt);

/** "3–5 Dec 2026", "3 Dec 2026", "31 Dec 2026 – 2 Jan 2027", in India time. */
export function dateRange(start: Date, end: Date): string {
  const full = (x: Date) => part(x, { day: 'numeric', month: 'short', year: 'numeric' });
  const [a, b] = [full(start), full(end)];
  if (a === b) return a;
  const sameMonth = part(start, { month: 'short', year: 'numeric' }) === part(end, { month: 'short', year: 'numeric' });
  return sameMonth ? `${part(start, { day: 'numeric' })}–${b}` : `${a} – ${b}`;
}

/** "Thu 3 Dec, 10:30 am" in India time. */
export const dayTime = (x: Date) => part(x, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

export interface MemberLike { uid: string; role: string; name?: string; phone?: string; bio?: { name?: string } | null; uploads?: number; joinedAt?: Date }
export interface AdminRow { phone: string; name: string; joined: boolean }

/**
 * The Wedding's admins other than the Representative. Nothing marks a sign-in yet, so an admin
 * counts as joined once their member record carries a Sceno name (decisions 06 and 09 may change this).
 */
export function adminRows(members: MemberLike[], representativeId: string): AdminRow[] {
  return members
    .filter((m) => m.role === 'admin' && m.uid !== representativeId)
    .map((m) => ({ phone: m.phone ?? '', name: m.name ?? '', joined: !!m.name?.trim() }));
}

export interface GuestRow { uid: string; name: string; uploads: number; joinedAt: Date | null }
/** Everyone in the Wedding who isn't an admin, the latest to join first. The Bio name wins; '' if there is none yet. */
export function guestRows(members: MemberLike[]): GuestRow[] {
  return members
    .filter((m) => m.role !== 'admin' && m.role !== 'coadmin')
    .map((m) => ({ uid: m.uid, name: (m.bio?.name || m.name || '').trim(), uploads: m.uploads ?? 0, joinedAt: m.joinedAt ?? null }))
    .sort((a, b) => (b.joinedAt?.getTime() ?? 0) - (a.joinedAt?.getTime() ?? 0));
}

/** purgeDeleted (functions/src/index.ts) removes deleted photos after this long. */
export const KEEP_DELETED_DAYS = 30;
/** Whole days a deleted photo can still be restored; at least 1 until the daily clean-up takes it. */
export const daysLeft = (deletedAt: Date, now = new Date()) => Math.max(1, KEEP_DELETED_DAYS - Math.floor((now.getTime() - deletedAt.getTime()) / 86400000));

/** Photo links are written by Guests' phones: only web addresses may become a link or picture here. */
export const webUrl = (u: unknown) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : '');

export const chunks = <T>(xs: T[], size: number): T[][] => Array.from({ length: Math.ceil(xs.length / size) }, (_, i) => xs.slice(i * size, (i + 1) * size));

/** Who may use the website: Representatives, and Staff (who also build the Patrika). */
export const isRepresentative = (claims: Record<string, unknown>) => claims.representative === true || isStaff(claims);
export const isStaff = (claims: Record<string, unknown>) => claims.staff === true;

/** "YYYY-MM-DDTHH:mm" in India time. */
const istLocal = (x: Date) => new Date(x.getTime() + 330 * 60000).toISOString().slice(0, 16);

/** A saved Wedding as the New Wedding form's values (shared/wedding.mjs WeddingForm), for Edit. */
export function editForm(page: {
  wedding: { title: string; city: string; startsAt: Date; endsAt: Date; representativeId: string };
  functions: { name: string; startsAt: Date; timeTbd: boolean; place: string; mapLink?: string }[];
  members: MemberLike[];
}) {
  const { wedding: w } = page;
  const [a = '', b = ''] = w.title.split(' & ');
  return {
    couple: [a, b], city: w.city, from: istLocal(w.startsAt).slice(0, 10), to: istLocal(w.endsAt).slice(0, 10),
    functions: page.functions.map((f) => ({ name: f.name, at: f.timeTbd ? '' : istLocal(f.startsAt), venue: f.place, mapLink: f.mapLink ?? '' })),
    admins: page.members.filter((m) => m.role === 'admin' && m.uid !== w.representativeId).map((m) => m.phone ?? '').filter(Boolean),
  };
}
