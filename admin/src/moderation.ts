/** What a Representative does with photos and Guests (ticket v2/10). firestore.rules isRep allows it for Weddings they set up. */
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import {
  collection, deleteDoc, doc, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, startAfter, updateDoc, where, writeBatch,
  type QueryDocumentSnapshot, type Timestamp,
} from 'firebase/firestore';
import { auth, call, db } from './firebase';
import { chunks, webUrl } from './model';

export type PhotoState = 'visible' | 'hidden' | 'deleted';
export interface Photo {
  id: string; functionId: string; by: string; takenAt: Date | null; state: PhotoState | 'pending'; stateAt: Date | null;
  /** Small picture for the grid, and the biggest one to look at. '' when the stored link isn't a web address. */
  thumb: string; full: string;
}
const photosOf = (weddingId: string) => collection(db, 'celebrations', weddingId, 'photos');
const date = (t: unknown) => (t as Timestamp | null | undefined)?.toDate?.() ?? null;
const toPhoto = (d: QueryDocumentSnapshot): Photo => ({
  id: d.id, functionId: d.get('subEventId') ?? '', by: d.get('uploaderName') || 'a Guest', takenAt: date(d.get('takenAt')), state: d.get('state'), stateAt: date(d.get('stateAt')),
  thumb: webUrl(d.get('thumbUrl') ?? d.get('url')), full: webUrl(d.get('mediumUrl') ?? d.get('url')),
});

const PAGE = 60;
/** One Function's photos in the album, oldest first, a page at a time. */
export async function functionPhotos(weddingId: string, functionId: string, after?: QueryDocumentSnapshot) {
  const s = await getDocs(query(photosOf(weddingId), where('subEventId', '==', functionId), where('state', '==', 'visible'), orderBy('takenAt'),
    ...(after ? [startAfter(after)] : []), limit(PAGE)));
  return { photos: s.docs.map(toPhoto), next: s.size === PAGE ? s.docs[PAGE - 1] : undefined };
}
/** Photos held for approval, oldest first. */
export async function waitingPhotos(weddingId: string): Promise<Photo[]> {
  const s = await getDocs(query(photosOf(weddingId), where('state', '==', 'pending')));
  return s.docs.map(toPhoto).sort((a, b) => (a.takenAt?.getTime() ?? 0) - (b.takenAt?.getTime() ?? 0));
}
export const waitingCount = (weddingId: string) => getCountFromServer(query(photosOf(weddingId), where('state', '==', 'pending'))).then((r) => r.data().count);
/** Hidden and deleted photos, the latest first. */
export async function removedPhotos(weddingId: string): Promise<Photo[]> {
  const s = await getDocs(query(photosOf(weddingId), where('state', 'in', ['deleted', 'hidden'])));
  return s.docs.map(toPhoto).sort((a, b) => (b.stateAt?.getTime() ?? 0) - (a.stateAt?.getTime() ?? 0));
}

export async function setPhotoState(weddingId: string, ids: string[], state: PhotoState) {
  for (const some of chunks(ids, 400)) { // Firestore writes at most 500 at once
    const b = writeBatch(db);
    some.forEach((id) => b.update(doc(photosOf(weddingId), id), { state, stateAt: serverTimestamp() }));
    await b.commit();
  }
}
/** Deletes for good. The server only does it within 5 minutes of the password being typed, so ask for it here. */
export async function deleteForever(weddingId: string, ids: string[], password: string) {
  const u = auth.currentUser!;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, password));
  for (const photoIds of chunks(ids, 200)) await call('purgePhotos', { celebrationId: weddingId, photoIds });
}
export const setHoldUploads = (weddingId: string, on: boolean) => updateDoc(doc(db, 'celebrations', weddingId), { holdUploads: on });
export const removeGuest = (weddingId: string, uid: string) => deleteDoc(doc(db, 'celebrations', weddingId, 'members', uid));
/** Family also see Functions kept for family only, and their photos. */
export const setFamily = (weddingId: string, uid: string, on: boolean) => updateDoc(doc(db, 'celebrations', weddingId, 'members', uid), { role: on ? 'family' : 'guest' });
