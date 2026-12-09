/** Firebase reads and writes for the Staff Patrika form: celebrations/{id}/patrika/{draft|published} and patrika/{id}/ media. */
import { doc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { call, db, storage } from './firebase';
import { emptyDraft, publishDoc, type PatrikaDoc } from './patrika';

const pdoc = (weddingId: string, which: 'draft' | 'published') => doc(db, 'celebrations', weddingId, 'patrika', which);

export async function loadPatrika(weddingId: string): Promise<{ draft: PatrikaDoc; published: PatrikaDoc | null }> {
  const [d, p] = await Promise.all([getDoc(pdoc(weddingId, 'draft')), getDoc(pdoc(weddingId, 'published'))]);
  const published = p.exists() ? (p.data() as PatrikaDoc) : null;
  // No draft yet: start from what Guests see, else empty.
  const draft = d.exists() ? (d.data() as PatrikaDoc) : published ? { ...published, status: 'draft' as const } : emptyDraft();
  return { draft, published };
}

export const saveDraft = (weddingId: string, draft: PatrikaDoc) => setDoc(pdoc(weddingId, 'draft'), { ...draft, status: 'draft' });

/** Publishes the draft: writes the published doc and records its version on the draft. */
export async function publish(weddingId: string, draft: PatrikaDoc, published: PatrikaDoc | null): Promise<PatrikaDoc> {
  const next = publishDoc(draft, published);
  const b = writeBatch(db);
  b.set(pdoc(weddingId, 'published'), next);
  b.set(pdoc(weddingId, 'draft'), { ...draft, status: 'draft', version: next.version, publishedAt: next.publishedAt });
  await b.commit();
  return next;
}

export function upload(path: string, file: File, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), file, { contentType: file.type });
    task.on('state_changed', (s) => onProgress(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), reject, () => resolve());
  });
}

const urls = new Map<string, Promise<string>>();
/** A URL Staff can load the media from (cached per path; paths never change content). */
export function mediaUrl(path: string): Promise<string> {
  if (!urls.has(path)) urls.set(path, getDownloadURL(ref(storage, path)).catch((e) => { urls.delete(path); throw e; }));
  return urls.get(path)!;
}

/** A short-lived token that opens the draft in the app (functions/src/patrika.ts). */
export const makePreview = (weddingId: string) => call<{ token: string; expiresAt: number }>('createPatrikaPreview', { weddingId });
