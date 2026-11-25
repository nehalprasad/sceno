/**
 * Gate pass: a Guest enters a Wedding with a Pass code, signed in anonymously (see GLOSSARY.md).
 * gatePasses/{passCode} { weddingId, createdBy, createdAt, redemptions } is written only here.
 *
 * Decision 05 (one pass per Guest or family, who issues, expiry, revoking) is still open:
 * issueGatePasses is the one place that changes when it lands. redeemGatePass only checks
 * that the pass exists and points at a Wedding.
 */
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { randomInt } from 'node:crypto';

// No 0/O or 1/I/L, so a code read aloud or off a card is typed right.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const MAX_PER_CALL = 500;
// Admins stand for Representatives until decision 06 settles roles.
const ISSUERS = ['admin', 'coadmin'];

const db = () => getFirestore();
const newCode = () => Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
export const normalisePassCode = (s: unknown) => (typeof s === 'string' ? s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

/** Decision 05 seam: today, an admin of the Wedding gets `count` reusable codes. */
export const issueGatePasses = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const { weddingId, count } = req.data as { weddingId: string; count: number };
  if (typeof weddingId !== 'string' || !weddingId) throw new HttpsError('invalid-argument', 'no_event');
  if (!Number.isInteger(count) || count < 1 || count > MAX_PER_CALL) throw new HttpsError('invalid-argument', 'count');
  const m = await db().doc(`celebrations/${weddingId}/members/${req.auth.uid}`).get();
  if (!m.exists || !ISSUERS.includes(m.get('role'))) throw new HttpsError('permission-denied', 'not_allowed');
  const codes: string[] = [];
  while (codes.length < count) {
    const code = newCode();
    // create() fails on a clash, so an existing pass is never overwritten.
    const made = await db().doc(`gatePasses/${code}`)
      .create({ weddingId, createdBy: req.auth.uid, createdAt: FieldValue.serverTimestamp(), redemptions: 0 })
      .then(() => true, (e: { code?: number }) => { if (e.code === 6) return false; throw e; }); // 6 = ALREADY_EXISTS
    if (made) codes.push(code);
  }
  return { codes };
});

/** The Wedding's Pass codes, newest first, for its admins (the Representative website). */
export const listGatePasses = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const { weddingId } = req.data as { weddingId: string };
  if (typeof weddingId !== 'string' || !weddingId) throw new HttpsError('invalid-argument', 'no_event');
  const m = await db().doc(`celebrations/${weddingId}/members/${req.auth.uid}`).get();
  if (!m.exists || !ISSUERS.includes(m.get('role'))) throw new HttpsError('permission-denied', 'not_allowed');
  const s = await db().collection('gatePasses').where('weddingId', '==', weddingId).get();
  return {
    passes: s.docs
      .map((d) => ({ code: d.id, redemptions: (d.get('redemptions') as number) ?? 0, createdAt: d.get('createdAt')?.toMillis?.() ?? 0 }))
      .sort((a, b) => b.createdAt - a.createdAt),
  };
});

/** Adds the caller to the pass's Wedding as a Guest; an existing member keeps their role. */
export const redeemGatePass = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const uid = req.auth.uid;
  const code = normalisePassCode((req.data as { passCode?: unknown })?.passCode);
  if (code.length !== CODE_LENGTH) throw new HttpsError('not-found', 'bad_pass');
  const pref = db().doc(`gatePasses/${code}`);
  const weddingId = await db().runTransaction(async (tx) => {
    const pass = await tx.get(pref);
    const wid = pass.get('weddingId') as string | undefined;
    if (!wid) throw new HttpsError('not-found', 'bad_pass');
    const wref = db().doc(`celebrations/${wid}`);
    const mref = wref.collection('members').doc(uid);
    const uref = db().doc(`users/${uid}`);
    const [wedding, member, profile] = await Promise.all([tx.get(wref), tx.get(mref), tx.get(uref)]);
    if (!wedding.exists) throw new HttpsError('not-found', 'bad_pass');
    if (member.exists) return wid;
    // The app's restore() drops a session with no profile, so an anonymous Guest gets an empty one.
    if (!profile.exists) tx.set(uref, { name: '' });
    tx.set(mref, { uid, name: '', phone: '', relation: '', role: 'guest', bio: null, uploads: 0, events: 'all', gatePass: code, joinedAt: FieldValue.serverTimestamp() });
    tx.update(wref, { 'stats.guests': FieldValue.increment(1) });
    tx.update(pref, { redemptions: FieldValue.increment(1) });
    return wid;
  });
  console.log('redeemGatePass', { uid, weddingId });
  return { weddingId };
});
