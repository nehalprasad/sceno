/**
 * Wedding account (decision 03, settled 2026-12-20).
 *
 * Every Wedding a Representative sets up gets its own Google account on Sceno's Google Workspace domain, named after
 * the Couple (riya.dev@<domain>, numbered if taken), and a Firebase Auth user with the same email. Every visible photo
 * is copied into that account's Drive, one folder per Function. The copies stay for as long as the Couple want them:
 * hiding, deleting or purging a photo in Sceno, or deleting the Wedding, never touches them.
 *
 * No key or secret: the functions' own service account signs for a Workspace admin through domain-wide delegation
 * (docs/FIREBASE.md, "Wedding accounts"). Two plain settings in functions/.env switch it on:
 *   WEDDING_ACCOUNT_DOMAIN   the Workspace domain the addresses are made on, e.g. weddings.sceno.in
 *   WEDDING_ACCOUNT_ADMIN    a Workspace admin the service account acts as, to create users
 * Without them the account waits as "not_set_up" and the Representative website says so.
 * In the emulator a stand-in Drive in Storage (weddingAccountDrive/<email>/...) runs the same steps end to end.
 *
 * Docs (functions only; the Representative who set the Wedding up, and Staff, read the first):
 *   weddingAccounts/{cid}               email, uid, status, error, attempts, folderId, folders{sid}, copied, needsRetry
 *   weddingAccounts/{cid}/copies/{pid}  state (copying | done | failed), driveFileId, error, at
 *   weddingAccountEmails/{local}        cid: claims the address, like joinCodes
 */
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { randomInt } from 'node:crypto';

const db = () => getFirestore();
const accountRef = (cid: string) => db().doc(`weddingAccounts/${cid}`);

/** creating: being made now · retrying: a step failed, the hourly job tries again · ready · not_set_up: no Workspace settings · failed: gave up */
export type AccountStatus = 'creating' | 'retrying' | 'ready' | 'not_set_up' | 'failed';
const MAX_ATTEMPTS = 24; // about a day of hourly retries; a new Workspace user's Drive can take a few minutes to appear
const LOCK_MS = 5 * 60_000;

// ---------- Names ----------

/** "Riya & Dev" -> "riya.dev". Letters and digits only; anything else (Devanagari, say) falls back to "wedding". */
export function addressFor(title: string): string {
  const parts = title.split(/&|\band\b|,/i).map((s) => s.normalize('NFKD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()).filter(Boolean);
  return (parts.join('.') || 'wedding').slice(0, 50);
}

/** A temporary password, shown once on the website; Google asks for a new one at first sign-in. */
function tempPassword(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from({ length: 14 }, () => abc[randomInt(abc.length)]).join('');
}

// ---------- Where the account lives ----------

interface Provider {
  domain: string;
  /** Whether an address is already a user in the domain. */
  exists(email: string): Promise<boolean>;
  createUser(email: string, title: string, password: string): Promise<void>;
  setPassword(email: string, password: string): Promise<void>;
  /** Makes a folder in the user's Drive and returns its id. */
  folder(email: string, name: string, parentId?: string): Promise<string>;
  removeFolder(email: string, id: string): Promise<void>;
  /** Uploads a file into a folder and returns its id. */
  upload(email: string, folderId: string, name: string, contentType: string, bytes: Buffer): Promise<string>;
}

function provider(): Provider | null {
  if (process.env.FUNCTIONS_EMULATOR === 'true') return devProvider;
  const domain = process.env.WEDDING_ACCOUNT_DOMAIN?.trim(); const admin = process.env.WEDDING_ACCOUNT_ADMIN?.trim();
  return domain && admin ? googleProvider(domain, admin) : null;
}

/** Emulator: users are docs, Drive is a folder in the Storage emulator. */
const devProvider: Provider = {
  domain: 'weddings.sceno.test',
  async exists(email) { return (await db().doc(`devWorkspaceUsers/${email}`).get()).exists; },
  async createUser(email, title) { await db().doc(`devWorkspaceUsers/${email}`).set({ title, at: FieldValue.serverTimestamp() }); },
  async setPassword(email) { await db().doc(`devWorkspaceUsers/${email}`).update({ passwordSetAt: FieldValue.serverTimestamp() }); },
  async folder(email, name, parentId) { return `${parentId ?? `weddingAccountDrive/${email}`}/${name.replace(/\//g, '-')}`; },
  async removeFolder() {},
  async upload(_email, folderId, name, contentType, bytes) {
    const path = `${folderId}/${name}`;
    await getStorage().bucket().file(path).save(bytes, { contentType, resumable: false });
    return path;
  },
};

/** Google Workspace through domain-wide delegation, signed by the runtime service account (no key file). */
function googleProvider(domain: string, admin: string): Provider {
  const DIRECTORY = 'https://www.googleapis.com/auth/admin.directory.user';
  const DRIVE = 'https://www.googleapis.com/auth/drive.file';
  const users = 'https://admin.googleapis.com/admin/directory/v1/users';
  const asAdmin = () => tokenFor(admin, DIRECTORY);
  return {
    domain,
    async exists(email) {
      const r = await fetch(`${users}/${encodeURIComponent(email)}`, { headers: { Authorization: `Bearer ${await asAdmin()}` } });
      if (r.status === 404) return false;
      await must(r, 'look up user'); return true;
    },
    async createUser(email, title, password) {
      const r = await fetch(users, {
        method: 'POST', headers: { Authorization: `Bearer ${await asAdmin()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ primaryEmail: email, name: { givenName: title.slice(0, 60), familyName: 'Wedding' }, password, changePasswordAtNextLogin: true,
          ...(process.env.WEDDING_ACCOUNT_ORG_UNIT ? { orgUnitPath: process.env.WEDDING_ACCOUNT_ORG_UNIT } : {}) }),
      });
      if (r.status === 409) return; // made by an earlier try
      await must(r, 'create user');
    },
    async setPassword(email, password) {
      await must(await fetch(`${users}/${encodeURIComponent(email)}`, {
        method: 'PUT', headers: { Authorization: `Bearer ${await asAdmin()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, changePasswordAtNextLogin: true }),
      }), 'set password');
    },
    async folder(email, name, parentId) {
      const r = await must(await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST', headers: { Authorization: `Bearer ${await tokenFor(email, DRIVE)}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parentId ? { parents: [parentId] } : {}) }),
      }), 'make folder');
      return (await r.json()).id as string;
    },
    async removeFolder(email, id) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await tokenFor(email, DRIVE)}` } });
    },
    async upload(email, folderId, name, contentType, bytes) {
      const token = await tokenFor(email, DRIVE);
      const start = await must(await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Upload-Content-Type': contentType, 'X-Upload-Content-Length': String(bytes.length) },
        body: JSON.stringify({ name, parents: [folderId] }),
      }), 'start upload');
      const at = start.headers.get('location'); if (!at) throw new Error('start upload: no upload address');
      const done = await must(await fetch(at, { method: 'PUT', headers: { 'Content-Type': contentType }, body: new Uint8Array(bytes) }), 'upload');
      return (await done.json()).id as string;
    },
  };
}

async function must(r: Response, what: string): Promise<Response> {
  if (r.ok) return r;
  const text = (await r.text().catch(() => '')).slice(0, 300);
  throw new Error(`${what}: ${r.status} ${text}`);
}

const tokens = new Map<string, { token: string; until: number }>();
/** An access token that acts as `subject`, from a JWT the runtime service account signs through IAM (signJwt). */
async function tokenFor(subject: string, scope: string): Promise<string> {
  const key = `${subject} ${scope}`; const hit = tokens.get(key);
  if (hit && hit.until > Date.now()) return hit.token;
  const md = (p: string) => fetch(`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/${p}`, { headers: { 'Metadata-Flavor': 'Google' } });
  const sa = (await (await must(await md('email'), 'service account')).text()).trim();
  const own = ((await (await must(await md('token'), 'service account token')).json()) as { access_token: string }).access_token;
  const now = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ iss: sa, sub: subject, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const signed = await must(await fetch(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(sa)}:signJwt`, {
    method: 'POST', headers: { Authorization: `Bearer ${own}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }),
  }), 'sign');
  const { signedJwt } = (await signed.json()) as { signedJwt: string };
  const t = await must(await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedJwt }),
  }), `act as ${subject}`);
  const { access_token, expires_in } = (await t.json()) as { access_token: string; expires_in: number };
  tokens.set(key, { token: access_token, until: Date.now() + (expires_in - 300) * 1000 });
  return access_token;
}

// ---------- Setting up ----------

/** Claims the first free address: not claimed by another Wedding and not already a user in the domain. */
async function claimAddress(p: Provider, cid: string, title: string): Promise<string> {
  const base = addressFor(title);
  for (let n = 1; n < 50; n++) {
    const local = n === 1 ? base : `${base}${n}`;
    const claim = await db().runTransaction(async (tx) => {
      const r = db().doc(`weddingAccountEmails/${local}`); const s = await tx.get(r);
      if (s.exists) return s.get('cid') === cid ? 'mine' : 'taken';
      tx.set(r, { cid, at: FieldValue.serverTimestamp() }); return 'new';
    });
    const email = `${local}@${p.domain}`;
    if (claim === 'mine') return email; // this Wedding's already
    if (claim === 'taken') continue;
    if (!(await p.exists(email))) return email;
    await db().doc(`weddingAccountEmails/${local}`).set({ cid: null, takenInWorkspace: true }); // someone else's: never try it again
  }
  throw new Error('no free address');
}

/** Takes the set-up lock unless another run holds it, or the account is already ready. */
async function lock(cid: string, force: boolean): Promise<boolean> {
  return db().runTransaction(async (tx) => {
    const s = await tx.get(accountRef(cid)); const st = s.get('status') as AccountStatus | undefined;
    if (st === 'ready') return false;
    const held = s.get('lockedAt') as Timestamp | undefined;
    if (st === 'creating' && held && Date.now() - held.toMillis() < LOCK_MS) return false;
    if (st === 'failed' && !force) return false;
    tx.set(accountRef(cid), { status: 'creating', lockedAt: FieldValue.serverTimestamp(), ...(force ? { attempts: 0 } : {}) }, { merge: true });
    return true;
  });
}

/** Makes the Workspace user, the Firebase user and the Drive folder; each step is skipped when an earlier try did it. */
export async function setUp(cid: string, force = false): Promise<void> {
  const w = await db().doc(`celebrations/${cid}`).get();
  if (!w.exists || w.get('kind') !== 'wedding') return;
  const p = provider();
  if (!p) { await accountRef(cid).set({ status: 'not_set_up', error: null }, { merge: true }); return; }
  if (!(await lock(cid, force))) return;
  const ref = accountRef(cid);
  const title: string = w.get('title.en') || 'Wedding';
  try {
    let email: string | undefined = (await ref.get()).get('email');
    if (!email) { email = await claimAddress(p, cid, title); await ref.set({ email, createdAt: FieldValue.serverTimestamp() }, { merge: true }); }
    if (!(await p.exists(email))) await p.createUser(email, title, tempPassword()); // the Representative makes a password to hand over

    const auth = getAuth();
    const user = await auth.getUserByEmail(email).catch(() => auth.createUser({ email, emailVerified: true, displayName: title }));
    await auth.setCustomUserClaims(user.uid, { weddingAccount: cid });

    let folderId: string | undefined = (await ref.get()).get('folderId');
    if (!folderId) { folderId = await p.folder(email, `Sceno · ${title}`); await ref.update({ folderId }); }

    await ref.update({ status: 'ready', uid: user.uid, error: null, attempts: 0, readyAt: FieldValue.serverTimestamp(), lockedAt: FieldValue.delete() });
    console.log('weddingAccount ready', { weddingId: cid, email });
  } catch (e) {
    const attempts = ((await ref.get()).get('attempts') ?? 0) + 1;
    const status: AccountStatus = attempts >= MAX_ATTEMPTS ? 'failed' : 'retrying';
    await ref.update({ status, attempts, error: String((e as Error).message ?? e).slice(0, 500), lockedAt: FieldValue.delete() });
    console.warn('weddingAccount set up failed', { weddingId: cid, attempts, error: String(e) });
    return;
  }
  await copyMissing(cid);
}

// ---------- Copying photos ----------

/** The Drive folder for a Function, made the first time it is needed. */
async function functionFolder(p: Provider, cid: string, sid: string): Promise<string> {
  const ref = accountRef(cid); const a = await ref.get();
  const known = a.get(`folders.${sid}`) as string | undefined; if (known) return known;
  const name = (await db().doc(`celebrations/${cid}/subEvents/${sid}`).get()).get('name') || 'Other photos';
  const made = await p.folder(a.get('email'), name, a.get('folderId'));
  const kept = await db().runTransaction(async (tx) => {
    const now = (await tx.get(ref)).get(`folders.${sid}`) as string | undefined;
    if (now) return now;
    tx.update(ref, { [`folders.${sid}`]: made }); return made;
  });
  if (kept !== made) await p.removeFolder(a.get('email'), made); // another copy made it at the same moment
  return kept;
}

/** "2026-12-04 00.40 Priya Sharma abc123.jpg": sorts by time in Drive and says who took it. */
function fileName(pid: string, photo: FirebaseFirestore.DocumentData, path: string): string {
  const at = (photo.takenAt as Timestamp | undefined)?.toDate() ?? new Date();
  const ist = new Date(at.getTime() + 330 * 60_000).toISOString(); // the Wedding's time, India
  const ext = path.split('.').pop()?.toLowerCase() ?? 'jpg';
  const who = String(photo.uploaderName ?? '').replace(/[\\/:*?"<>|]/g, '').trim();
  return `${ist.slice(0, 10)} ${ist.slice(11, 16).replace(':', '.')}${who ? ` ${who}` : ''} ${pid}.${ext}`;
}

/** Copies one photo once. Returns false if it failed (the hourly job tries again). */
async function copyOne(p: Provider, cid: string, pid: string, photo: FirebaseFirestore.DocumentData): Promise<boolean> {
  const path = photo.storagePath as string | undefined;
  if (!path) return true; // nothing in Storage to copy (an outside link)
  const cref = accountRef(cid).collection('copies').doc(pid);
  const mine = await db().runTransaction(async (tx) => {
    const c = await tx.get(cref); const st = c.get('state');
    const stale = st === 'copying' && Date.now() - (c.get('at') as Timestamp).toMillis() > 15 * 60_000;
    if (st === 'done' || (st === 'copying' && !stale)) return false;
    tx.set(cref, { state: 'copying', at: FieldValue.serverTimestamp() }); return true;
  });
  if (!mine) return true;
  try {
    const folderId = await functionFolder(p, cid, photo.subEventId);
    const file = getStorage().bucket().file(path);
    const [[bytes], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
    const email = (await accountRef(cid).get()).get('email');
    const driveFileId = await p.upload(email, folderId, fileName(pid, photo, path), meta.contentType ?? 'image/jpeg', bytes);
    await cref.set({ state: 'done', driveFileId, at: FieldValue.serverTimestamp() });
    await accountRef(cid).update({ copied: FieldValue.increment(1) });
    return true;
  } catch (e) {
    await cref.set({ state: 'failed', error: String((e as Error).message ?? e).slice(0, 300), at: FieldValue.serverTimestamp() });
    await accountRef(cid).update({ needsRetry: true });
    console.warn('weddingAccount copy failed', { weddingId: cid, photoId: pid, error: String(e) });
    return false;
  }
}

/** Copies every visible photo not yet copied, four at a time. */
export async function copyMissing(cid: string): Promise<{ copied: number; failed: number }> {
  const p = provider(); const a = await accountRef(cid).get();
  if (!p || a.get('status') !== 'ready') return { copied: 0, failed: 0 };
  const [photos, copies] = await Promise.all([
    db().collection(`celebrations/${cid}/photos`).where('state', '==', 'visible').get(),
    accountRef(cid).collection('copies').where('state', '==', 'done').get(),
  ]);
  const done = new Set(copies.docs.map((d) => d.id));
  const todo = photos.docs.filter((d) => !done.has(d.id) && d.get('storagePath'));
  let copied = 0; let failed = 0;
  for (let i = 0; i < todo.length; i += 4) {
    const r = await Promise.all(todo.slice(i, i + 4).map((d) => copyOne(p, cid, d.id, d.data())));
    r.forEach((ok) => (ok ? copied++ : failed++));
  }
  await accountRef(cid).update({ needsRetry: failed > 0, lastCopyAt: FieldValue.serverTimestamp() });
  return { copied, failed };
}

// ---------- Triggers and calls ----------

/** A new Wedding: make its account. */
export const onWeddingCreated = onDocumentCreated({ document: 'celebrations/{cid}', timeoutSeconds: 300, memory: '1GiB' }, async (e) => {
  if (e.data?.get('kind') === 'wedding') await setUp(e.params.cid);
});

/** A photo that became visible (uploaded, approved or restored): copy it. */
export const copyPhotoToWeddingAccount = onDocumentWritten({ document: 'celebrations/{cid}/photos/{pid}', timeoutSeconds: 300, memory: '1GiB' }, async (e) => {
  const before = e.data?.before.data(); const after = e.data?.after.data();
  if (!after || after.state !== 'visible' || before?.state === 'visible' || !after.storagePath) return;
  const p = provider(); if (!p) return;
  if ((await accountRef(e.params.cid).get()).get('status') !== 'ready') return; // copied when the account is ready
  await copyOne(p, e.params.cid, e.params.pid, after);
});

/** Every hour: finish accounts still being made and copy photos that failed. */
export const retryWeddingAccounts = onSchedule({ schedule: 'every 60 minutes', timeoutSeconds: 540, memory: '1GiB' }, async () => {
  const waiting = await db().collection('weddingAccounts').where('status', 'in', ['creating', 'retrying']).limit(20).get();
  for (const d of waiting.docs) await setUp(d.id);
  const behind = await db().collection('weddingAccounts').where('needsRetry', '==', true).limit(20).get();
  for (const d of behind.docs) await copyMissing(d.id);
});

/** The Representative who set the Wedding up, or Staff. */
async function representativeOf(req: CallableRequest): Promise<string> {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const weddingId = String((req.data as { weddingId?: string })?.weddingId ?? '');
  if (!weddingId) throw new HttpsError('invalid-argument', 'weddingId');
  const w = await db().doc(`celebrations/${weddingId}`).get();
  if (!w.exists) throw new HttpsError('not-found', 'wedding');
  if (req.auth.token.staff !== true && w.get('representativeId') !== req.auth.uid) throw new HttpsError('permission-denied', 'not_your_wedding');
  return weddingId;
}

/** "Set up" (a Wedding from before this existed, or one that failed) and "Copy missing photos" on the website. */
export const setUpWeddingAccount = onCall({ timeoutSeconds: 540, memory: '1GiB' }, async (req) => {
  const cid = await representativeOf(req);
  const st = (await accountRef(cid).get()).get('status') as AccountStatus | undefined;
  if (st === 'ready') return { status: st, ...(await copyMissing(cid)) };
  await setUp(cid, true);
  return { status: (await accountRef(cid).get()).get('status') as AccountStatus };
});

/** A new temporary password for the Couple, shown once and never stored; Google asks them to change it at sign-in. */
export const newWeddingAccountPassword = onCall(async (req) => {
  const cid = await representativeOf(req);
  const a = await accountRef(cid).get(); const p = provider();
  if (!p || a.get('status') !== 'ready') throw new HttpsError('failed-precondition', 'not_ready');
  const password = tempPassword();
  await p.setPassword(a.get('email'), password);
  await accountRef(cid).update({ passwordSetAt: FieldValue.serverTimestamp() });
  console.log('weddingAccount new password', { weddingId: cid, by: req.auth!.uid });
  return { email: a.get('email') as string, password };
});
