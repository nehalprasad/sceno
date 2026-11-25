/**
 * Bio: a Guest's own details within a Wedding (see GLOSSARY.md). Downloads need one.
 * celebrations/{wid}/members/{uid}.bio is null until completeBio writes it; clients never write it directly.
 *
 * Decision 07 (what the Bio holds) is still open: today it is the name only.
 * completeBio and cleanBio are the one place that changes when it lands.
 */
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const MAX_NAME = 60;

/** Decision 07 seam: validates and shapes what a Bio holds. */
export function cleanBio(data: unknown): { name: string } {
  const name = String((data as { name?: unknown })?.name ?? '').trim().slice(0, MAX_NAME);
  if (!name) throw new HttpsError('invalid-argument', 'bio_name');
  return { name };
}

export const completeBio = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign_in');
  const { weddingId } = req.data as { weddingId?: unknown };
  if (typeof weddingId !== 'string' || !weddingId) throw new HttpsError('invalid-argument', 'no_event');
  const bio = cleanBio(req.data);
  const mref = getFirestore().doc(`celebrations/${weddingId}/members/${req.auth.uid}`);
  if (!(await mref.get()).exists) throw new HttpsError('permission-denied', 'not_allowed');
  // An anonymous Guest joins with an empty name; the Bio name becomes their name in the album.
  await mref.update({ bio: { ...bio, at: FieldValue.serverTimestamp() }, name: bio.name });
  return { bio };
});
