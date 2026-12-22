import { collection, collectionGroup, doc, getDoc, getDocs, query, where, type Timestamp } from 'firebase/firestore';
import { call, db } from './firebase';
import type { MemberLike } from './model';

export interface Wedding {
  id: string; title: string; city: string; startsAt: Date; endsAt: Date; joinCode: string; representativeId: string; guests: number; photos: number;
  /** Guests' new photos wait for approval. */
  holdUploads: boolean;
}
export interface WeddingFunction { id: string; name: string; startsAt: Date; timeTbd: boolean; place: string; mapLink: string; photos: number }
/** The reusable code on the table card, QR and invite. */
export interface CardPass { code: string; joined: number }
/** A code that lets one Guest in. */
export interface PersonalPass { code: string; createdAt: number; used: boolean; usedByName: string | null }
export interface Passes { card: CardPass | null; personal: PersonalPass[] }

const toWedding = (id: string, d: Record<string, any>): Wedding => ({
  id, title: d.title?.en ?? '', city: d.city?.en ?? '', joinCode: d.joinCode ?? id, representativeId: d.representativeId ?? '',
  startsAt: (d.startsAt as Timestamp).toDate(), endsAt: (d.endsAt as Timestamp).toDate(), guests: d.stats?.guests ?? 0, photos: d.stats?.photos ?? 0,
  holdUploads: d.holdUploads === true,
});

/** The Weddings this Representative created: their own admin memberships (the query the rules allow), then the Weddings they set up. */
export async function myWeddings(uid: string): Promise<Wedding[]> {
  const ms = await getDocs(query(collectionGroup(db, 'members'), where('uid', '==', uid)));
  const ws = await Promise.all(ms.docs.filter((m) => m.get('role') === 'admin').map((m) => getDoc(m.ref.parent.parent!)));
  return ws.filter((w) => w.exists() && w.get('representativeId') === uid)
    .map((w) => toWedding(w.id, w.data()!))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
}

export async function weddingPage(id: string) {
  const ref = doc(db, 'celebrations', id);
  const [w, subs, members] = await Promise.all([getDoc(ref), getDocs(collection(ref, 'subEvents')), getDocs(collection(ref, 'members'))]);
  if (!w.exists()) return null;
  const functions: WeddingFunction[] = subs.docs.map((s) => ({
    id: s.id, name: s.get('name'), startsAt: (s.get('startsAt') as Timestamp).toDate(), timeTbd: !!s.get('timeTbd'), place: s.get('place')?.en ?? '', mapLink: s.get('mapLink') ?? '', photos: s.get('photoCount') ?? 0,
  })).sort((a, b) => Number(a.timeTbd) - Number(b.timeTbd) || a.startsAt.getTime() - b.startsAt.getTime()); // untimed last
  return { wedding: toWedding(w.id, w.data()), functions, members: members.docs.map((m) => ({ ...m.data(), uid: m.id, joinedAt: (m.get('joinedAt') as Timestamp | undefined)?.toDate() }) as MemberLike) };
}

/** A Guest asking for a new Pass code because theirs was used by someone else or turned off. */
export interface CodeRequest { id: string; phone: string; passCode: string; reason: 'used' | 'off'; status: 'open' | 'sent'; createdAt: number; sentCode: string | null; whatsapp: boolean }
export const listCodeRequests = (weddingId: string) => call<CodeRequest[]>('listCodeRequests', { weddingId });
/** Makes a new personal code for the request (or returns the one already made). */
export const answerCodeRequest = (weddingId: string, requestId: string) => call<{ code: string; phone: string; whatsapp: boolean; text: string }>('answerCodeRequest', { weddingId, requestId });
export const listPasses = (weddingId: string) => call<Passes>('listGatePasses', { weddingId });
/** Issue more personal codes; with 0, just makes the card code if the Wedding has none. */
export const issuePasses = (weddingId: string, count: number) => call<{ cardCode: string; codes: string[] }>('issueGatePasses', { weddingId, count });
/** Turns the card code and its QR off and returns the new one. */
export const changeCardCode = (weddingId: string) => call<{ cardCode: string }>('changeCardCode', { weddingId }).then((r) => r.cardCode);

/** The Wedding's own Google account (functions/src/weddingAccount.ts). null: none yet (a Wedding from before them). */
export interface WeddingAccount {
  email: string | null; status: 'creating' | 'retrying' | 'ready' | 'not_set_up' | 'failed'; error: string | null;
  copied: number; needsRetry: boolean; passwordSetAt: Date | null;
}
export async function weddingAccount(weddingId: string): Promise<WeddingAccount | null> {
  const s = await getDoc(doc(db, 'weddingAccounts', weddingId)).catch(() => null);
  if (!s?.exists()) return null;
  const d = s.data();
  return { email: d.email ?? null, status: d.status, error: d.error ?? null, copied: d.copied ?? 0, needsRetry: !!d.needsRetry, passwordSetAt: (d.passwordSetAt as Timestamp | undefined)?.toDate() ?? null };
}
/** Makes the account (again), or when it is ready copies any photos not yet in its Drive. */
export const setUpWeddingAccount = (weddingId: string) => call<{ status: WeddingAccount['status']; copied?: number; failed?: number }>('setUpWeddingAccount', { weddingId });
/** A temporary password, returned once and never stored. */
export const newWeddingAccountPassword = (weddingId: string) => call<{ email: string; password: string }>('newWeddingAccountPassword', { weddingId });
