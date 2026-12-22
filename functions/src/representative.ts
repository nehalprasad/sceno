/**
 * Who may run a Wedding, and what they must confirm before deleting for good.
 * Nobody in the app runs a Wedding: Guests (and Family) only see it, add photos and report them.
 *   deleteCelebration callable {celebrationId}   its Representative, within 5 minutes of typing their password
 */
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

const WINDOW_MS = 5 * 60 * 1000;
const db = () => getFirestore();

/** Representatives carry the Auth custom claim `representative: true` (scripts/make-representative.mjs);
 * Staff (`staff: true`, scripts/make-staff.mjs) set up Weddings too. Returns the caller's uid. */
export function requireRepresentative(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  if (req.auth.token.representative !== true && req.auth.token.staff !== true) throw new HttpsError('permission-denied', 'not_representative');
  return req.auth.uid;
}

/** The caller must be the Representative (or Staff member) who set this Wedding up; isRep in firestore.rules. Returns their uid. */
export async function requireWeddingRepresentative(req: CallableRequest, weddingId: unknown): Promise<string> {
  const uid = requireRepresentative(req);
  if (typeof weddingId !== 'string' || !weddingId || weddingId.includes('/')) throw new HttpsError('invalid-argument', 'no_event');
  if ((await db().doc(`celebrations/${weddingId}`).get()).get('representativeId') !== uid) throw new HttpsError('permission-denied', 'not_allowed');
  return uid;
}

/** Throws failed-precondition 'reverify' unless the caller typed their password in the last 5 minutes. */
export function requireFreshPassword(req: CallableRequest) {
  const t = req.auth?.token;
  if (t?.firebase?.sign_in_provider !== 'password' || Date.now() - t.auth_time * 1000 >= WINDOW_MS) throw new HttpsError('failed-precondition', 'reverify');
}

export const deleteCelebration = onCall(async (req) => {
  const { celebrationId } = (req.data ?? {}) as { celebrationId?: unknown };
  await requireWeddingRepresentative(req, celebrationId);
  requireFreshPassword(req);
  const ref = db().doc(`celebrations/${celebrationId}`);
  await getStorage().bucket().deleteFiles({ prefix: `celebrations/${celebrationId}/` }).catch(() => {});
  await db().recursiveDelete(ref);
  await db().doc(`invitePreviews/${celebrationId}`).delete().catch(() => {});
  return { ok: true };
});
