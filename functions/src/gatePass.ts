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
import { defineSecret } from 'firebase-functions/params';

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
    if (!wid) throw new HttpsError('not-found', 'bad_pass');
    if (pass.get('off')) throw new HttpsError('failed-precondition', 'pass_off');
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

const REQUESTS_PER_GUEST = 3;
const META_WA_TOKEN = defineSecret('META_WA_TOKEN');
const META_WA_PHONE_ID = defineSecret('META_WA_PHONE_ID');
/** Meta-approved template (category Utility). Its body must be, word for word:
 *  "Sceno has sent you a wedding invite code for the {{1}} wedding on {{2}}. Your code: {{3}}. Open {{4}} or enter it in the Sceno app." */
export const NEW_CODE_TEMPLATE = 'sceno_new_code';
const JOIN_BASE = 'https://sceno.app';

const ist = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...o });
/** "2–3 Dec 2026", "30 Nov – 2 Dec 2026", "3 Dec 2026". */
export function weddingDates(a: Date, b: Date) {
  const full = (x: Date) => ist(x, { day: 'numeric', month: 'short', year: 'numeric' });
  if (full(a) === full(b)) return full(a);
  const sameMonth = ist(a, { month: 'short', year: 'numeric' }) === ist(b, { month: 'short', year: 'numeric' });
  return sameMonth ? `${ist(a, { day: 'numeric' })}–${full(b)}` : `${ist(a, { day: 'numeric', month: 'short' })} – ${full(b)}`;
}
/** The words of the new-code message, filled in; the template's {{1}}..{{4}}. */
export const newCodeParams = (title: string, dates: string, code: string, joinCode: string) => [title, dates, code, `${JOIN_BASE}/${joinCode}?p=${code}`];
export const newCodeText = ([t, d, c, l]: string[]) => `Sceno has sent you a wedding invite code for the ${t} wedding on ${d}. Your code: ${c}. Open ${l} or enter it in the Sceno app.`;

/** Sends the new-code template on WhatsApp. False when WhatsApp isn't set up (emulators, dev) or Meta refuses. */
async function sendNewCode(phone: string, params: string[]): Promise<boolean> {
  const to = phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
  const secret = (s: typeof META_WA_TOKEN) => { try { return s.value(); } catch { return ''; } };
  const token = process.env.FUNCTIONS_EMULATOR === 'true' ? '' : secret(META_WA_TOKEN);
  const phoneId = token ? secret(META_WA_PHONE_ID) : '';
  if (!token || token === 'dev' || !phoneId) { console.log(`[dev] WhatsApp not set up; would send to +${to}: ${newCodeText(params)}`); return false; }
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: {
        name: NEW_CODE_TEMPLATE, language: { code: 'en' }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] } }),
    });
    if (!res.ok) console.warn('sendNewCode', res.status, await res.text().catch(() => ''));
    return res.ok;
  } catch (e) {
    console.warn('sendNewCode', e);
    return false;
  }
}
const cleanPhone = (s: unknown) => (typeof s === 'string' ? s.replace(/[^\d+]/g, '') : '');

/**
 * A Guest whose Pass code was used by someone else or turned off asks for a new one.
 * codeRequests/{id} { weddingId, passCode, reason, phone, uid, status: 'open'|'sent', createdAt, sentCode?, sentAt? }
 */
export const requestPassCode = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const { passCode, phone: rawPhone } = (req.data ?? {}) as { passCode?: unknown; phone?: unknown };
  const code = normalisePassCode(passCode);
  const phone = cleanPhone(rawPhone);
  if (phone.replace('+', '').length < 10 || phone.length > 16) throw new HttpsError('invalid-argument', 'bad_phone');
  const pass = await db().doc(`gatePasses/${code || '-'}`).get();
  const weddingId = pass.get('weddingId') as string | undefined;
  if (!weddingId) throw new HttpsError('not-found', 'bad_pass');
  const off = !!pass.get('off');
  const used = pass.get('kind') === 'personal' && !!pass.get('usedBy') && pass.get('usedBy') !== req.auth.uid;
  if (!off && !used) throw new HttpsError('failed-precondition', 'pass_works');
  const reason = off ? 'off' : 'used';
  // At most REQUESTS_PER_GUEST requests ever, answered or not, so one person cannot farm codes.
  const mine = await db().collection('codeRequests').where('uid', '==', req.auth.uid).get();
  if (mine.size >= REQUESTS_PER_GUEST) throw new HttpsError('resource-exhausted', 'too_many');
  await db().collection('codeRequests').add({ weddingId, passCode: code, reason, phone, uid: req.auth.uid, status: 'open', createdAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** The Wedding's code requests, open first then newest. For its admins (the website). */
export const listCodeRequests = onCall(async (req) => {
  const { weddingId } = await issuer(req);
  const snap = await db().collection('codeRequests').where('weddingId', '==', weddingId).get();
  return snap.docs.map((d) => ({
    id: d.id, phone: d.get('phone'), passCode: d.get('passCode'), reason: d.get('reason'), status: d.get('status'),
    createdAt: (d.get('createdAt')?.toMillis?.() as number | undefined) ?? 0, sentCode: d.get('sentCode') ?? null, whatsapp: !!d.get('whatsappSent'),
  })).sort((a, b) => Number(a.status === 'sent') - Number(b.status === 'sent') || b.createdAt - a.createdAt);
});

/**
 * Makes a new personal pass for a request, marks it sent and sends it on WhatsApp from Sceno's number.
 * Asking again returns the same code (and tries WhatsApp again if it failed). `text` is the message, for the manual links.
 */
export const answerCodeRequest = onCall({ secrets: [META_WA_TOKEN, META_WA_PHONE_ID] }, async (req) => {
  const { weddingId, uid } = await issuer(req);
  const { requestId } = req.data as { requestId?: unknown };
  if (typeof requestId !== 'string' || !requestId) throw new HttpsError('invalid-argument', 'no_request');
  const ref = db().doc(`codeRequests/${requestId}`);
  const [r, w] = await Promise.all([ref.get(), db().doc(`celebrations/${weddingId}`).get()]);
  if (r.get('weddingId') !== weddingId) throw new HttpsError('not-found', 'no_request');
  const phone = r.get('phone') as string;
  let code = r.get('sentCode') as string | undefined;
  if (!code) {
    code = await makePass(weddingId, uid);
    await ref.update({ status: 'sent', sentCode: code, sentAt: FieldValue.serverTimestamp(), sentBy: uid });
  }
  const start = w.get('startsAt')?.toDate?.() as Date | undefined;
  const end = (w.get('endsAt')?.toDate?.() as Date | undefined) ?? start;
  const params = newCodeParams(w.get('title')?.en ?? '', start && end ? weddingDates(start, end) : '', code, w.get('joinCode') ?? weddingId);
  const whatsapp = r.get('whatsappSent') ? true : await sendNewCode(phone, params);
  if (whatsapp && !r.get('whatsappSent')) await ref.update({ whatsappSent: true });
  return { code, phone, whatsapp, text: newCodeText(params) };
});
