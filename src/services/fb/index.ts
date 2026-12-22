/**
 * Firebase backend. Same shape as ./mock so screens don't care which one runs.
 *
 * Firestore layout
 *   users/{uid}                         name, phone, avatarUrl, prefs
 *   users/{uid}/notices/{nid}           kind, text{en,hi}, at, read, link
 *   celebrations/{cid}                  title, city, venue, startsAt, endsAt, coverAccent, ownerId, published, stats
 *   celebrations/{cid}/members/{uid}    uid, name, phone, relation, role(guest|family), uploads, events, joinedAt
 *   celebrations/{cid}/invites/{iid}    name, phone, invitedAt, joined
 *   celebrations/{cid}/subEvents/{sid}  name, startsAt, endsAt, place, dress, note, accent, private, photoCount, guestCount
 *   celebrations/{cid}/photos/{pid}     subEventId, url, storagePath, width, height, takenAt, uploaderId, uploaderName,
 *                                       tags, state(visible|hidden|deleted|pending), stateAt, private, reports,
 *                                       thumbUrl (~400px), mediumUrl (~1200px) written by functions/src/thumbs.ts
 * Counters (photoCount, stats, uploads) are kept by Cloud Functions, never by the app.
 */
import {
  collection, collectionGroup, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc,
  Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { onAuthStateChanged, signInAnonymously, signInWithCustomToken, signOut as fbSignOut } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { emuUrl, fb } from '../firebase';
import type {
  Celebration, Notice, OtpChannelResult, WaLoginStart, Photo, PickedAsset, Prefs, UploadOpts, SubEvent, User,
} from '../types';

const iso = (v: unknown): string => (v instanceof Timestamp ? v.toDate().toISOString() : typeof v === 'string' ? v : new Date().toISOString());
const call = <I, O>(name: string) => httpsCallable<I, O>(fb().fns, name);
const uid = () => fb().auth.currentUser?.uid ?? null;

// Which celebration a sub-event / photo id lives in (screens pass bare ids).
const where_ = new Map<string, string>();
let activeCid: string | null = null;
const cidOf = (id: string) => where_.get(id) ?? activeCid;

let me: User | null = null;

async function loadMe(u: { uid: string; phoneNumber?: string | null }): Promise<User> {
  const snap = await getDoc(doc(fb().db, 'users', u.uid));
  const d = snap.data() ?? {};
  me = { id: u.uid, name: d.name ?? '', phone: d.phone ?? u.phoneNumber ?? '', avatar: emuUrl(d.avatarUrl) };
  return me;
}

// ---------- Auth ----------
export const auth = {
  async requestOtp(phone: string, channel: 'whatsapp' | 'sms' = 'whatsapp'): Promise<OtpChannelResult> {
    const r = await call<{ phone: string; channel: string }, OtpChannelResult>('sendOtp')({ phone, channel });
    return r.data;
  },
  async verifyOtp(requestId: string, code: string, name: string, phone: string): Promise<User> {
    let r;
    try { r = await call<{ requestId: string; code: string; name: string }, { token: string; uid: string }>('verifyOtp')({ requestId, code, name }); }
    catch (e) { throw new Error((e as Error).message === 'expired' ? 'expired' : 'bad_code'); }
    const cred = await signInWithCustomToken(fb().auth, r.data.token);
    const u = await loadMe(cred.user);
    if (!u.name) { me = { ...u, name, phone }; }
    return me!;
  },
  async startWaLogin(phone: string, name: string): Promise<WaLoginStart> {
    const r = await call<{ phone: string; name: string }, WaLoginStart>('startWaLogin')({ phone, name });
    return r.data;
  },
  /** Null while the guest hasn't sent the WhatsApp message yet; signs in once they have. */
  async checkWaLogin(loginId: string, secret: string, name: string, phone: string): Promise<User | null> {
    const r = await call<{ loginId: string; secret: string; name: string }, { status: string; token?: string }>('checkWaLogin')({ loginId, secret, name });
    if (r.data.status !== 'verified' || !r.data.token) return null;
    const cred = await signInWithCustomToken(fb().auth, r.data.token);
    const u = await loadMe(cred.user);
    if (!u.name) { me = { ...u, name, phone }; }
    return me!;
  },
  /** Emulator / dev only: pretends the WhatsApp message arrived. */
  async devVerifyWaLogin(loginId: string, secret: string): Promise<void> {
    await call<{ loginId: string; secret: string }, unknown>('devVerifyWaLogin')({ loginId, secret });
  },
  /** Waits for Firebase to restore the saved session (AsyncStorage), then loads the profile. */
  restore(): Promise<User | null> {
    return new Promise((resolve) => {
      const off = onAuthStateChanged(fb().auth, async (u) => {
        off();
        if (!u) { me = null; return resolve(null); }
        // A saved login whose account no longer exists (database reset, account deleted):
        // wipe everything stored on the phone so the app starts completely fresh.
        const wipe = async () => { me = null; await fbSignOut(fb().auth).catch(() => {}); await AsyncStorage.clear().catch(() => {}); resolve(null); };
        try {
          await u.getIdToken(true); // fails if the account was deleted on the server
          const exists = (await getDoc(doc(fb().db, 'users', u.uid))).exists();
          if (!exists) return wipe();
          resolve(await loadMe(u));
        } catch { await wipe(); }
      });
    });
  },
  async updateProfile(patch: { name?: string; avatarUri?: string }): Promise<User | null> {
    const id = uid(); if (!id || !me) return null;
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name) data.name = patch.name;
    if (patch.avatarUri) {
      const path = `avatars/${id}.jpg`;
      await putFile(path, patch.avatarUri);
      data.avatarUrl = await getDownloadURL(ref(fb().storage, path));
    }
    await setDoc(doc(fb().db, 'users', id), data, { merge: true });
    me = { ...me, ...(patch.name ? { name: patch.name } : {}), ...(data.avatarUrl ? { avatar: data.avatarUrl as string } : {}) };
    return me;
  },
  /** Gate pass: signs in anonymously if needed, redeems the Pass code, returns the Guest and the Wedding id. */
  async enterWithPass(passCode: string): Promise<{ user: User; weddingId: string }> {
    const u = fb().auth.currentUser ?? (await signInAnonymously(fb().auth)).user;
    const r = await call<{ passCode: string }, { weddingId: string }>('redeemGatePass')({ passCode });
    return { user: await loadMe(u), weddingId: r.data.weddingId };
  },
  /** Asks the Wedding's Representative for a new Pass code, to be sent to this number. */
  async requestPassCode(passCode: string, phone: string): Promise<void> {
    if (!fb().auth.currentUser) await signInAnonymously(fb().auth);
    await call<{ passCode: string; phone: string }, { ok: boolean }>('requestPassCode')({ passCode, phone });
  },
  async deleteAccount() { await call('deleteAccount')({}); await auth.signOut(); },
  async signOut() { me = null; await fbSignOut(fb().auth).catch(() => {}); },
};

// ---------- Celebrations ----------
function toCelebration(id: string, d: Record<string, any>): Celebration {
  return {
    id, title: d.title, city: d.city, venue: d.venue ?? d.city, startsAt: iso(d.startsAt), endsAt: iso(d.endsAt),
    coverAccent: d.coverAccent ?? '#7A1E2C', joinCode: d.joinCode ?? undefined, kind: d.kind, published: !!d.published, subEventCount: d.subEventCount, guestCount: d.stats?.guests,
  };
}
function toSub(cid: string, id: string, d: Record<string, any>): SubEvent {
  where_.set(id, cid);
  return {
    id, celebrationId: cid, name: d.name, startsAt: iso(d.startsAt), endsAt: d.endsAt ? iso(d.endsAt) : undefined,
    place: d.place, dress: d.dress ?? undefined, note: d.note ?? undefined, accent: d.accent ?? '#F2C14E', private: !!d.private, mapsQuery: d.mapsQuery, mapLink: d.mapLink ?? undefined, cover: d.cover ? { ...d.cover, url: emuUrl(d.cover.url) } : undefined,
    photoCount: d.photoCount ?? 0, guestCount: d.guestCount ?? 0, timeTbd: !!d.timeTbd,
  };
}

export const events = {
  async listMine(): Promise<Celebration[]> {
    const id = uid(); if (!id) return [];
    const ms = await getDocs(query(collectionGroup(fb().db, 'members'), where('uid', '==', id)));
    const out = await Promise.all(ms.docs.map(async (m) => {
      const cid = m.ref.parent.parent!.id;
      const c = await getDoc(doc(fb().db, 'celebrations', cid));
      return c.exists() ? toCelebration(cid, c.data()) : null;
    }));
    return out.filter((c): c is Celebration => !!c).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  },
  async get(id: string): Promise<Celebration | undefined> {
    activeCid = id;
    const c = await getDoc(doc(fb().db, 'celebrations', id));
    return c.exists() ? toCelebration(id, c.data()) : undefined;
  },
  /** Public invite preview, readable before sign-in (see firestore.rules: invitePreview). */
  async byInvite(code: string): Promise<Celebration | undefined> {
    const c = await getDoc(doc(fb().db, 'invitePreviews', code));
    if (c.exists()) return toCelebration(code, c.data());
    // A name-based code ("ishan-pinki") points at the real id.
    const j = await getDoc(doc(fb().db, 'joinCodes', code));
    const cid = j.exists() ? (j.data().cid as string) : undefined;
    if (!cid) return undefined;
    const p = await getDoc(doc(fb().db, 'invitePreviews', cid));
    return p.exists() ? toCelebration(cid, p.data()) : undefined;
  },
  /** `invite` is the ?i= code of a link for chosen parts; without it the guest sees every public part. */
  async join(celebrationId: string, invite?: string): Promise<void> {
    await call<{ celebrationId: string; invite?: string }, unknown>('joinCelebration')({ celebrationId, ...(invite ? { invite } : {}) });
  },
  async subEvents(celebrationId: string): Promise<SubEvent[]> {
    activeCid = celebrationId;
    // Rules aren't filters: guests must ask only for non-private parts or the whole query is refused.
    const id = uid();
    const m = id ? (await getDoc(doc(fb().db, 'celebrations', celebrationId, 'members', id))).data() : undefined;
    const family = m?.role === 'family';
    const col = collection(fb().db, 'celebrations', celebrationId, 'subEvents');
    // Invited to chosen parts only: rules can't prove `sid in events` for a query, so read each part.
    if (!family && Array.isArray(m?.events)) {
      const got = await Promise.all((m!.events as string[]).map((sid) => getDoc(doc(col, sid)).catch(() => null)));
      return got.filter((d) => d?.exists()).map((d) => toSub(celebrationId, d!.id, d!.data()!))
        .filter((x) => !x.private).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    }
    const q = family ? query(col, orderBy('startsAt')) : query(col, where('private', '==', false), orderBy('startsAt'));
    const s = await getDocs(q);
    return s.docs.map((d) => toSub(celebrationId, d.id, d.data()));
  },
  async subEvent(id: string): Promise<SubEvent | undefined> {
    const cid = cidOf(id); if (!cid) return undefined;
    const d = await getDoc(doc(fb().db, 'celebrations', cid, 'subEvents', id));
    return d.exists() ? toSub(cid, id, d.data()) : undefined;
  },
};

// ---------- Photos ----------
function toPhoto(cid: string, id: string, d: Record<string, any>): Photo {
  where_.set(id, cid);
  return {
    id, subEventId: d.subEventId, uri: emuUrl(d.url), width: d.width ?? 1000, height: d.height ?? 1000, takenAt: iso(d.takenAt),
    uploadedBy: { id: d.uploaderId, name: d.uploaderName ?? '' }, tags: d.tags ?? [], hidden: d.state !== 'visible', noDownload: d.noDownload === true,
    thumb: emuUrl(d.thumbUrl) ?? undefined, medium: emuUrl(d.mediumUrl) ?? undefined,
  };
}
/** Bio (GLOSSARY.md): downloads need one. Mirrors canDownload in storage.rules. */
export const bio = {
  async canDownload(cid: string): Promise<boolean> {
    const id = uid(); if (!id) return false;
    const m = (await getDoc(doc(fb().db, 'celebrations', cid, 'members', id))).data();
    return m?.bio != null;
  },
  async complete(cid: string, name: string): Promise<void> {
    await call<{ weddingId: string; name: string }, unknown>('completeBio')({ weddingId: cid, name });
  },
};

export const photoService = {
  async forSubEvent(subEventId: string): Promise<Photo[]> {
    const cid = cidOf(subEventId); if (!cid) return [];
    // The private filter lets security rules prove guests never read family-only photos.
    const sub = await events.subEvent(subEventId);
    const s = await getDocs(query(collection(fb().db, 'celebrations', cid, 'photos'),
      where('subEventId', '==', subEventId), where('state', '==', 'visible'), where('private', '==', !!sub?.private), orderBy('takenAt'), limit(500)));
    return s.docs.map((d) => toPhoto(cid, d.id, d.data()));
  },
  async get(id: string): Promise<Photo | undefined> {
    const cid = cidOf(id); if (!cid) return undefined;
    const d = await getDoc(doc(fb().db, 'celebrations', cid, 'photos', id));
    return d.exists() ? toPhoto(cid, id, d.data()) : undefined;
  },
};

async function putFile(path: string, uri: string, contentType = 'image/jpeg', onProgress?: (f: number) => void) {
  const blob = await (await fetch(uri)).blob();
  await new Promise<void>((resolve, reject) => {
    uploadBytesResumable(ref(fb().storage, path), blob, { contentType }).on('state_changed',
      (s) => onProgress?.(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), reject, () => resolve());
  });
}

export const uploads = {
  /** Storage first, then the Firestore doc; the onPhotoCreated function updates every counter. */
  async put(celebrationId: string, a: PickedAsset, subEventId: string, by: { id: string; name: string }, opts?: UploadOpts): Promise<Photo> {
    const col = collection(fb().db, 'celebrations', celebrationId, 'photos');
    const pref = opts?.id ? doc(col, opts.id) : doc(col);
    // Retries reuse the same id, so a photo that already landed is never written twice.
    // The photos read rule reads resource.data, so a get on an id that hasn't landed yet is refused rather than
    // empty. Your own photo docs are always readable, so a refusal here means it isn't there yet.
    if (opts?.id) {
      const prev = await getDoc(pref).catch((e: { code?: string }) => { if (e?.code === 'permission-denied') return null; throw e; });
      if (prev?.exists()) return toPhoto(celebrationId, pref.id, prev.data());
    }
    const [sub, cel] = await Promise.all([
      getDoc(doc(fb().db, 'celebrations', celebrationId, 'subEvents', subEventId)),
      getDoc(doc(fb().db, 'celebrations', celebrationId))]);
    const held = cel.data()?.holdUploads === true;
    const path = `celebrations/${celebrationId}/${by.id}/${pref.id}.jpg`;
    await putFile(path, a.uri, 'image/jpeg', opts?.onProgress);
    const url = await getDownloadURL(ref(fb().storage, path));
    const data = {
      subEventId, url, storagePath: path, width: a.width, height: a.height,
      takenAt: a.takenAt ? Timestamp.fromDate(new Date(a.takenAt)) : serverTimestamp(),
      uploaderId: by.id, uploaderName: by.name, tags: [], state: held ? 'pending' : 'visible', private: sub.data()?.private === true, createdAt: serverTimestamp(),
    };
    await setDoc(pref, data);
    return toPhoto(celebrationId, pref.id, { ...data, takenAt: a.takenAt ?? new Date().toISOString() });
  },
  async mine(celebrationId: string, userId: string): Promise<Photo[]> {
    const s = await getDocs(query(collection(fb().db, 'celebrations', celebrationId, 'photos'),
      where('uploaderId', '==', userId), where('state', 'in', ['visible', 'pending']), orderBy('takenAt', 'desc'), limit(60)));
    return s.docs.map((d) => toPhoto(celebrationId, d.id, d.data()));
  },
};

// ---------- Notifications ----------
let unread = 0;
export const inbox = {
  async list(): Promise<Notice[]> {
    const id = uid(); if (!id) return [];
    const s = await getDocs(query(collection(fb().db, 'users', id, 'notices'), orderBy('at', 'desc'), limit(50)));
    const list = s.docs.map((d) => { const n = d.data(); return { id: d.id, kind: n.kind, text: n.text, at: iso(n.at), read: !!n.read, link: n.link } as Notice; });
    unread = list.filter((n) => !n.read).length;
    return list;
  },
  async markAllRead() {
    const id = uid(); if (!id) return;
    const s = await getDocs(query(collection(fb().db, 'users', id, 'notices'), where('read', '==', false)));
    const b = writeBatch(fb().db); s.docs.forEach((d) => b.update(d.ref, { read: true })); await b.commit();
    unread = 0;
  },
  async markRead(nid: string) {
    const id = uid(); if (!id) return;
    await updateDoc(doc(fb().db, 'users', id, 'notices', nid), { read: true });
  },
  unreadCount: () => unread,
};

// ---------- Moderation ----------
/** Guests can only report. Hiding and deleting is the Representative's, on the website (admin/). */
export const moderation = {
  async report(celebrationId: string, photoId: string) {
    await call<{ celebrationId: string; photoId: string }, unknown>('reportPhoto')({ celebrationId, photoId });
  },
};

// ---------- Preferences ----------
const DEFAULT_PREFS: Prefs = { waUpdates: true, push: true, findMe: false, fullQuality: false, wifiOnly: false, othersDownload: true, muteDuringEvents: false };
export const settings = {
  async get(): Promise<Prefs> {
    const id = uid(); if (!id) return DEFAULT_PREFS;
    const d = await getDoc(doc(fb().db, 'users', id));
    return { ...DEFAULT_PREFS, ...(d.data()?.prefs ?? {}) };
  },
  async set(patch: Partial<Prefs>): Promise<Prefs> {
    const id = uid(); const next = { ...(await settings.get()), ...patch };
    if (id) await setDoc(doc(fb().db, 'users', id), { prefs: next }, { merge: true });
    return next;
  },
};
