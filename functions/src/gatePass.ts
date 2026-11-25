/**
 * Gate pass: a Guest enters a Wedding with a Pass code, signed in anonymously (see GLOSSARY.md).
 * gatePasses/{passCode} { weddingId, kind, createdBy, createdAt, redemptions, off?, usedBy?, usedAt? }
 * is written only here (and by scripts/migrate-pass-kinds.mjs).
 *
 * Ticket 12 (the user's choice, ahead of decision 05): each Wedding has one reusable **card** pass
 * (table card, QR, invite) and any number of **personal** passes that work once. Changing the card
 * code turns the old card pass `off`. Decision 05 may still change who issues and expiry: the
 * issuing callables here are the place that changes.
 */
import { FieldValue, getFirestore, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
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

/** The caller must be an admin of the Wedding; returns its id and the caller's uid. */
async function issuer(req: CallableRequest) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const { weddingId } = (req.data ?? {}) as { weddingId?: unknown };
  if (typeof weddingId !== 'string' || !weddingId) throw new HttpsError('invalid-argument', 'no_event');
  const m = await db().doc(`celebrations/${weddingId}/members/${req.auth.uid}`).get();
  if (!m.exists || !ISSUERS.includes(m.get('role'))) throw new HttpsError('permission-denied', 'not_allowed');
  return { weddingId, uid: req.auth.uid };
}

/** Writes a new personal pass under a fresh code; create() fails on a clash, so an existing pass is never overwritten. */
async function makePass(weddingId: string, uid: string): Promise<string> {
  for (;;) {
    const code = newCode();
    const made = await db().doc(`gatePasses/${code}`)
      .create({ weddingId, kind: 'personal', createdBy: uid, createdAt: FieldValue.serverTimestamp(), redemptions: 0 })
      .then(() => true, (e: { code?: number }) => { if (e.code === 6) return false; throw e; }); // 6 = ALREADY_EXISTS
    if (made) return code;
  }
}

/**
 * In one transaction, so two calls at once never leave two live card codes: keeps the Wedding's
 * card pass (or, with `replace`, turns it off) and makes a new one when needed. Returns the card code.
 */
const settleCard = (weddingId: string, uid: string, replace: boolean) => db().runTransaction(async (tx) => {
  const cards = (await tx.get(db().collection('gatePasses').where('weddingId', '==', weddingId).where('kind', '==', 'card'))).docs.filter((d) => !d.get('off'));
  if (cards.length && !replace) return cards[0].id;
  let ref = db().doc(`gatePasses/${newCode()}`);
  while ((await tx.get(ref)).exists) ref = db().doc(`gatePasses/${newCode()}`);
  for (const d of cards) tx.update(d.ref, { off: true, offAt: FieldValue.serverTimestamp() });
  tx.create(ref, { weddingId, kind: 'card', createdBy: uid, createdAt: FieldValue.serverTimestamp(), redemptions: 0 });
  return ref.id;
});

/**
 * Issue more: `count` personal passes (0 is allowed). A Wedding with no card pass gets one first,
 * so a new Wedding always ends up with exactly one. Returns the card code and the new personal codes.
 */
export const issueGatePasses = onCall(async (req) => {
  const { weddingId, uid } = await issuer(req);
  const { count } = req.data as { count: number };
  if (!Number.isInteger(count) || count < 0 || count > MAX_PER_CALL) throw new HttpsError('invalid-argument', 'count');
  const cardCode = await settleCard(weddingId, uid, false);
  const codes: string[] = [];
  while (codes.length < count) codes.push(await makePass(weddingId, uid));
  return { cardCode, codes };
});

/** Turns the current card code (and its QR) off and issues a new one. */
export const changeCardCode = onCall(async (req) => {
  const { weddingId, uid } = await issuer(req);
  return { cardCode: await settleCard(weddingId, uid, true) };
});

/**
 * The Wedding's card code with how many joined with it, and its personal codes (newest first),
 * each Unused or Used, with the Guest's name once they have a Bio. For its admins (the website).
 */
export const listGatePasses = onCall(async (req) => {
  const { weddingId } = await issuer(req);
  const s = await db().collection('gatePasses').where('weddingId', '==', weddingId).get();
  const at = (d: FirebaseFirestore.DocumentSnapshot) => d.get('createdAt')?.toMillis?.() ?? 0;
  const card = s.docs.filter((d) => d.get('kind') === 'card' && !d.get('off')).sort((a, b) => at(b) - at(a))[0];
  const personal = s.docs.filter((d) => d.get('kind') === 'personal').sort((a, b) => at(b) - at(a));
  const users = [...new Set(personal.map((d) => d.get('usedBy') as string | undefined).filter((u): u is string => !!u))];
  const members = users.length ? await db().getAll(...users.map((u) => db().doc(`celebrations/${weddingId}/members/${u}`))) : [];
  const bioName = new Map(members.map((m) => [m.id, (m.get('bio')?.name as string | undefined) ?? null]));
  return {
    card: card ? { code: card.id, joined: (card.get('redemptions') as number) ?? 0 } : null,
    personal: personal.map((d) => {
      const usedBy = d.get('usedBy') as string | undefined;
      return { code: d.id, createdAt: at(d), used: !!usedBy, usedByName: usedBy ? bioName.get(usedBy) ?? null : null };
    }),
  };
});

/**
 * Adds the caller to the pass's Wedding as a Guest; an existing member keeps their role.
 * A card pass works any number of times. A personal pass works once: another Guest gets pass_used,
 * while the Guest who used it just gets the Wedding again. A card pass that was changed is bad_pass.
 */
export const redeemGatePass = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const uid = req.auth.uid;
  const code = normalisePassCode((req.data as { passCode?: unknown })?.passCode);
  if (code.length !== CODE_LENGTH) throw new HttpsError('not-found', 'bad_pass');
  const pref = db().doc(`gatePasses/${code}`);
  const weddingId = await db().runTransaction(async (tx: Transaction) => {
    const pass = await tx.get(pref);
    const wid = pass.get('weddingId') as string | undefined;
    if (!wid || pass.get('off')) throw new HttpsError('not-found', 'bad_pass');
    const wref = db().doc(`celebrations/${wid}`);
    const mref = wref.collection('members').doc(uid);
    const uref = db().doc(`users/${uid}`);
    const [wedding, member, profile] = await Promise.all([tx.get(wref), tx.get(mref), tx.get(uref)]);
    if (!wedding.exists) throw new HttpsError('not-found', 'bad_pass');
    if (member.exists) return wid;
    const personal = pass.get('kind') === 'personal';
    if (personal && pass.get('usedBy') && pass.get('usedBy') !== uid) throw new HttpsError('failed-precondition', 'pass_used');
    // The app's restore() drops a session with no profile, so an anonymous Guest gets an empty one.
    if (!profile.exists) tx.set(uref, { name: '' });
    tx.set(mref, { uid, name: '', phone: '', relation: '', role: 'guest', bio: null, uploads: 0, events: 'all', gatePass: code, joinedAt: FieldValue.serverTimestamp() });
    tx.update(wref, { 'stats.guests': FieldValue.increment(1) });
    tx.update(pref, { redemptions: FieldValue.increment(1), ...(personal ? { usedBy: uid, usedAt: FieldValue.serverTimestamp() } : {}) });
    return wid;
  });
  console.log('redeemGatePass', { uid, weddingId });
  return { weddingId };
});
