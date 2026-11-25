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

export interface MemberLike { uid: string; role: string; name?: string; phone?: string }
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

export const isRepresentative = (claims: Record<string, unknown>) => claims.representative === true;
