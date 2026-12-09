/**
 * Patrika previews (ticket 03). Staff make a short-lived preview token for a Wedding's draft Patrika; the admin
 * site shows it as a QR code. Opening it in the app (sceno://patrika/preview/<token>) reads the draft through
 * `openPatrikaPreview`, without publishing and without the phone being Staff or a member of the Wedding.
 * Tokens live in patrikaPreviews/{token}; the rules deny every client, so only these functions touch them.
 */
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { randomBytes, randomUUID } from 'node:crypto';

/** How long a preview QR keeps working. */
export const PREVIEW_MINUTES = 30;

const db = () => getFirestore();
const isStaff = (req: CallableRequest) => req.auth?.token.staff === true;

/** Staff only: a new preview token for this Wedding's draft Patrika. */
export const createPatrikaPreview = onCall(async (req) => {
  if (!isStaff(req)) throw new HttpsError('permission-denied', 'not_staff');
  const weddingId = String((req.data as { weddingId?: unknown })?.weddingId ?? '');
  if (!weddingId) throw new HttpsError('invalid-argument', 'no_event');
  const draft = await db().doc(`celebrations/${weddingId}/patrika/draft`).get();
  if (!draft.exists) throw new HttpsError('failed-precondition', 'no_draft');
  const token = randomBytes(15).toString('base64url');
  const expiresAt = Date.now() + PREVIEW_MINUTES * 60000;
  await db().doc(`patrikaPreviews/${token}`).set({ weddingId, createdBy: req.auth!.uid, expiresAt: Timestamp.fromMillis(expiresAt) });
  return { token, expiresAt };
});

/** A download URL for a Storage path, made with the file's download token (added if it has none). */
async function downloadUrl(path: string): Promise<string | null> {
  const file = getStorage().bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [meta] = await file.getMetadata();
  let token = String(meta.metadata?.firebaseStorageDownloadTokens ?? '').split(',')[0];
  if (!token) {
    token = randomUUID();
    await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
  }
  const emu = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  const host = emu ? `http://${emu.replace(/^https?:\/\//, '')}` : 'https://firebasestorage.googleapis.com';
  return `${host}/v0/b/${file.bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

/** Anyone holding an unexpired token: the draft Patrika with the Wedding data it renders, and media URLs. */
export const openPatrikaPreview = onCall(async (req) => {
  const token = String((req.data as { token?: unknown })?.token ?? '');
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) throw new HttpsError('not-found', 'preview_gone');
  const t = await db().doc(`patrikaPreviews/${token}`).get();
  if (!t.exists || (t.get('expiresAt') as Timestamp).toMillis() < Date.now()) throw new HttpsError('not-found', 'preview_gone');
  const cref = db().doc(`celebrations/${t.get('weddingId')}`);
  const [w, draft, subs] = await Promise.all([cref.get(), cref.collection('patrika').doc('draft').get(), cref.collection('subEvents').get()]);
  if (!w.exists || !draft.exists) throw new HttpsError('not-found', 'preview_gone');
  const d = draft.data()!;
  const photos: Record<string, { url: string; crop: unknown }> = {};
  for (const [slot, p] of Object.entries((d.photos ?? {}) as Record<string, { path: string; crop: unknown }>)) {
    const url = await downloadUrl(p.path);
    if (url) photos[slot] = { url, crop: p.crop };
  }
  const songUrl = d.song?.path ? await downloadUrl(d.song.path) : null;
  const iso = (x: unknown) => (x as Timestamp).toDate().toISOString();
  return {
    templateId: d.templateId,
    wedding: { title: w.get('title') ?? { en: '' }, startsAt: iso(w.get('startsAt')) },
    functions: subs.docs.map((s) => ({
      id: s.id, name: s.get('name'), startsAt: iso(s.get('startsAt')), place: s.get('place') ?? { en: '' }, private: !!s.get('private'),
      timeTbd: !!s.get('timeTbd'), ...(s.get('mapLink') ? { mapLink: s.get('mapLink') } : {}),
    })),
    photos,
    song: songUrl ? { url: songUrl, startSec: Number(d.song.startSec) || 0 } : null,
  };
});
