/**
 * End-to-end backend checks against the local emulator, signing in as real seeded people
 * through the same client SDK the app uses. Two ways to run:
 *   npm run test:backend:clean   starts fresh emulators on other ports, seeds them, tests, shuts them down (nothing else needed)
 *   npm run test:backend         against your running emulators (`npm run emulators`, then `npm run seed`)
 */
import { createRequire } from 'node:module';
const requireFn = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = { app: requireFn('firebase-admin/app'), auth: requireFn('firebase-admin/auth'), fs: requireFn('firebase-admin/firestore') };
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously, signInWithCustomToken } from 'firebase/auth';
import { setLogLevel, collectionGroup, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, query, setDoc, serverTimestamp, updateDoc, where, Timestamp } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { migratePassKinds } from './lib/migratePassKinds.mjs';
import { connectStorageEmulator, getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Ports: your running emulators by default; `npm run test:backend:clean` starts its own on other ports (firebase.test.json).
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9098';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9198';
const port = (host) => Number(host.split(':').pop());
const PORTS = { firestore: port(process.env.FIRESTORE_EMULATOR_HOST), auth: port(process.env.FIREBASE_AUTH_EMULATOR_HOST),
  storage: port(process.env.FIREBASE_STORAGE_EMULATOR_HOST), functions: Number(process.env.FUNCTIONS_EMULATOR_PORT ?? 5011) };
/** Waits for what a trigger does (counters, previews) instead of sleeping a fixed time and hoping. */
async function until(what, fn, ms = 20000) {
  for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 300))) {
    const v = await fn(); if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
  }
}
const projectId = 'demo-sceno';
admin.app.initializeApp({ projectId });
const adb = admin.fs.getFirestore();
const CID = 'aarav-meera';

let pass = 0, fail = 0;
const ok = (name) => { pass++; console.log(`  ✓ ${name}`); };
const bad = (name, e) => { fail++; console.log(`  ✗ ${name}${e ? `: ${e.message ?? e}` : ''}`); };
async function expectOk(name, fn) { try { await fn(); ok(name); } catch (e) { bad(name, e); } }
async function expectDenied(name, fn) {
  try { await fn(); bad(name, new Error('was allowed')); } catch (e) {
    const code = String(e.code ?? e.message);
    /permission|unauthorized/.test(code) ? ok(name) : bad(name, e);
  }
}

let n = 0;
async function as(uid, claims) {
  const app = initializeApp({ apiKey: 'demo-key', projectId, storageBucket: 'demo-sceno.appspot.com' }, `t${n++}`);
  const auth = getAuth(app); connectAuthEmulator(auth, `http://127.0.0.1:${PORTS.auth}`, { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', PORTS.firestore);
  const fns = getFunctions(app, 'asia-south1'); connectFunctionsEmulator(fns, '127.0.0.1', PORTS.functions);
  const st = getStorage(app); connectStorageEmulator(st, '127.0.0.1', PORTS.storage);
  if (uid) await signInWithCustomToken(auth, await admin.auth.getAuth().createCustomToken(uid, claims));
  return { app, db, fns, st, call: (name, data) => httpsCallable(fns, name)(data) };
}

async function main() {
  setLogLevel('silent'); // expected denials would otherwise print as errors
  // A private (family-only) photo in Pheras, written with admin rights.
  await adb.doc(`celebrations/${CID}/photos/pheras-0`).set({
    subEventId: 'pheras', url: 'https://picsum.photos/seed/pheras0/800/1200', width: 800, height: 1200,
    takenAt: admin.fs.Timestamp.now(), uploaderId: 'sunita', uploaderName: 'Sunita', tags: [], state: 'visible', private: true,
  });
  await new Promise((r) => setTimeout(r, 1500));

  console.log('\nGuest privacy (Priya, guest)');
  const priya = await as('priya');
  await expectOk('reads visible Haldi photos', async () => {
    const s = await getDocs(query(collection(priya.db, `celebrations/${CID}/photos`), where('subEventId', '==', 'haldi'), where('state', '==', 'visible'), where('private', '==', false)));
    if (!s.size) throw new Error('no photos');
  });
  await expectOk('lists the itinerary without family-only parts (as the app does)', async () => {
    const s = await getDocs(query(collection(priya.db, `celebrations/${CID}/subEvents`), where('private', '==', false)));
    const names = s.docs.map((d) => d.get('name'));
    if (names.includes('Pheras') || !names.includes('Haldi')) throw new Error(names.join(','));
  });
  await expectDenied('cannot list every part including family-only ones', () => getDocs(collection(priya.db, `celebrations/${CID}/subEvents`)));
  await expectDenied('cannot read the family-only Pheras sub-event', () => getDoc(doc(priya.db, `celebrations/${CID}/subEvents/pheras`)));
  await expectDenied('cannot query family-only photos', () => getDocs(query(collection(priya.db, `celebrations/${CID}/photos`), where('subEventId', '==', 'pheras'), where('state', '==', 'visible'), where('private', '==', true))));
  await expectDenied('cannot read a family-only photo directly', () => getDoc(doc(priya.db, `celebrations/${CID}/photos/pheras-0`)));
  await expectDenied('cannot hide a photo (admins only)', () => updateDoc(doc(priya.db, `celebrations/${CID}/photos/haldi-1`), { state: 'hidden' }));
  await expectDenied('cannot make herself co-admin', () => updateDoc(doc(priya.db, `celebrations/${CID}/members/priya`), { role: 'coadmin' }));
  await expectDenied('cannot read the invite list', () => getDocs(collection(priya.db, `celebrations/${CID}/invites`)));
  await expectDenied('cannot upload a photo as someone else', () => setDoc(doc(collection(priya.db, `celebrations/${CID}/photos`)), {
    subEventId: 'haldi', url: 'x', uploaderId: 'rohan', state: 'visible', private: false, takenAt: Timestamp.now() }));
  await expectDenied('cannot mark a Pheras upload as public', () => setDoc(doc(collection(priya.db, `celebrations/${CID}/photos`)), {
    subEventId: 'pheras', url: 'x', uploaderId: 'priya', state: 'visible', private: false, takenAt: Timestamp.now() }));
  await expectDenied('cannot publish the album', () => priya.call('publishStory', { celebrationId: CID }));

  console.log('\nFamily (Sunita)');
  const sunita = await as('sunita');
  await expectOk('reads the family-only Pheras sub-event', () => getDoc(doc(sunita.db, `celebrations/${CID}/subEvents/pheras`)));
  await expectOk('reads family-only photos', async () => {
    const s = await getDocs(query(collection(sunita.db, `celebrations/${CID}/photos`), where('subEventId', '==', 'pheras'), where('state', '==', 'visible'), where('private', '==', true)));
    if (s.size !== 1) throw new Error(`got ${s.size}`);
  });

  console.log('\nOutsider (signed in, not invited)');
  await admin.auth.getAuth().createUser({ uid: 'stranger', phoneNumber: '+919899999999' }).catch(() => {});
  const stranger = await as('stranger');
  await expectDenied('cannot read the event', () => getDoc(doc(stranger.db, `celebrations/${CID}`)));
  await expectDenied('cannot read photos', () => getDoc(doc(stranger.db, `celebrations/${CID}/photos/haldi-1`)));
  await expectOk('can read the public invite preview', () => getDoc(doc(stranger.db, `invitePreviews/${CID}`)));
  await expectOk('joins with the invite link', async () => {
    await stranger.call('joinCelebration', { celebrationId: CID });
    const m = await adb.doc(`celebrations/${CID}/members/stranger`).get();
    if (m.get('role') !== 'guest') throw new Error(`role ${m.get('role')}`);
  });
  await expectOk('can read photos after joining', () => getDoc(doc(stranger.db, `celebrations/${CID}/photos/haldi-1`)));

  console.log('\nUpload (Rohan, guest)');
  const rohan = await as('rohan');
  // Wait for the seed's photo triggers to finish so the counter is settled before measuring.
  const visibleHaldi = async () => (await adb.collection(`celebrations/${CID}/photos`).where('subEventId', '==', 'haldi').where('state', '==', 'visible').get()).size;
  for (let i = 0; i < 40; i++) {
    if ((await adb.doc(`celebrations/${CID}/subEvents/haldi`).get()).get('photoCount') === await visibleHaldi()) break;
    await new Promise((res) => setTimeout(res, 500));
  }
  const before = (await adb.doc(`celebrations/${CID}/subEvents/haldi`).get()).get('photoCount');
  let rohanOriginal = '';
  await expectOk('uploads a photo to Storage + Firestore, counters update', async () => {
    const pref = doc(collection(rohan.db, `celebrations/${CID}/photos`));
    const path = rohanOriginal = `celebrations/${CID}/rohan/${pref.id}.jpg`;
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]); // tiny JPEG markers
    await uploadBytes(ref(rohan.st, path), bytes, { contentType: 'image/jpeg' });
    const url = await getDownloadURL(ref(rohan.st, path));
    await setDoc(pref, { subEventId: 'haldi', url, storagePath: path, width: 1, height: 1, takenAt: Timestamp.now(), uploaderId: 'rohan', uploaderName: 'Rohan', tags: [], state: 'visible', private: false, createdAt: serverTimestamp() });
    const count = async () => (await adb.doc(`celebrations/${CID}/subEvents/haldi`).get()).get('photoCount');
    await until(`photoCount ${before} -> ${before + 1}`, async () => (await count()) === before + 1);
  });
  await expectDenied('cannot upload into someone else\'s Storage folder', () => uploadBytes(ref(rohan.st, `celebrations/${CID}/priya/x.jpg`), new Uint8Array([1]), { contentType: 'image/jpeg' }));
  await expectOk('reports a photo; admin "waiting" count rises', async () => {
    await rohan.call('reportPhoto', { celebrationId: CID, photoId: 'haldi-3' });
    const r = (await adb.doc(`celebrations/${CID}`).get()).get('stats.reported');
    if (r !== 1) throw new Error(`reported ${r}`);
  });

  console.log('\nWedding creation (Representatives only)');
  await expectDenied('a signed-in non-Representative cannot create a Wedding', () => priya.call('createCelebration', { couple: ['Riya', 'Dev'], city: 'Goa', startsAt: new Date(2026, 11, 3).toISOString(), functions: [], adminPhones: [] }));
  await expectDenied('an admin of another Wedding is not a Representative', async () => (await as('meera')).call('createCelebration', { couple: ['Riya', 'Dev'], city: 'Goa', startsAt: new Date(2026, 11, 3).toISOString(), functions: [], adminPhones: [] }));

  console.log('\nAdmin (Nehal, a Representative)');
  const nehal = await as('nehal', { representative: true });
  let newId;
  await expectOk('a Representative creates a Wedding with only the ticked functions, on the chosen day, time not set, unique ids', async () => {
    const day = new Date(2026, 11, 3, 16).toISOString();
    const r = await nehal.call('createCelebration', { couple: ['Riya', 'Dev'], city: 'Goa', private: true, startsAt: day, functions: ['Haldi', 'Pheras'], adminPhones: [] });
    newId = r.data.id;
    const subs = await adb.collection(`celebrations/${newId}/subEvents`).get();
    const me = await adb.doc(`celebrations/${newId}/members/nehal`).get();
    const w = await adb.doc(`celebrations/${newId}`).get();
    if (w.get('title.en') !== 'Riya & Dev' || w.get('representativeId') !== 'nehal') throw new Error(JSON.stringify(w.data()));
    if (subs.size !== 2 || me.get('role') !== 'admin') throw new Error(`subs ${subs.size}, role ${me.get('role')}`);
    if (subs.docs.some((d) => !d.get('timeTbd') || d.get('startsAt').toDate().toISOString() !== day)) throw new Error('dates or timeTbd wrong');
    if (!subs.docs.find((d) => d.get('name') === 'Pheras')?.get('private')) throw new Error('Pheras not private');
    if (subs.docs.some((d) => ['haldi', 'pheras'].includes(d.id))) throw new Error('part ids must be unique, not names');
  });
  await expectOk('a wedding with nothing ticked gets one "Wedding day" part', async () => {
    const r = await nehal.call('createCelebration', { couple: ['Solo', 'Test'], city: 'Goa', startsAt: new Date(2026, 11, 3).toISOString(), functions: [], adminPhones: [] });
    const subs = await adb.collection(`celebrations/${r.data.id}/subEvents`).get();
    if (subs.size !== 1 || subs.docs[0].get('name') !== 'Wedding day') throw new Error(subs.docs.map((d) => d.get('name')).join(','));
  });
  await expectOk('the admins\' phone numbers become admins of the new Wedding (existing and new people)', async () => {
    const fresh = '+919811100001';
    await admin.auth.getAuth().getUserByPhoneNumber(fresh).then((u) => admin.auth.getAuth().deleteUser(u.uid), () => {});
    const r = await nehal.call('createCelebration', { couple: ['Asha', 'Kabir'], city: 'Jaipur', startsAt: new Date(2026, 11, 5).toISOString(), functions: ['Sangeet'], adminPhones: ['+919833333333', fresh] });
    const ms = await adb.collection(`celebrations/${r.data.id}/members`).where('role', '==', 'admin').get();
    const phones = ms.docs.map((d) => d.get('phone')).sort();
    if (!phones.includes('+919833333333') || !phones.includes(fresh)) throw new Error(phones.join(','));
    const u = await admin.auth.getAuth().getUserByPhoneNumber(fresh);
    if (!ms.docs.some((d) => d.id === u.uid)) throw new Error('new admin not keyed by their uid');
    if ((await adb.doc(`celebrations/${r.data.id}`).get()).get('stats.guests') !== ms.size) throw new Error('guest count');
  });
  await expectOk('functions can carry a time and venue; a multi-day Wedding keeps its last day', async () => {
    const r = await nehal.call('createCelebration', { couple: ['Tara', 'Neel'], city: 'Udaipur', startsAt: '2026-12-02T18:30:00.000Z', endsAt: '2026-12-05T18:29:00.000Z',
      functions: [{ name: 'Haldi', startsAt: '2026-12-03T05:00:00.000Z', venue: 'Lake lawn' }, { name: 'Reception', venue: '' }], adminPhones: [] });
    const w = await adb.doc(`celebrations/${r.data.id}`).get();
    if (w.get('endsAt').toDate().toISOString() !== '2026-12-05T18:29:00.000Z') throw new Error(`endsAt ${w.get('endsAt').toDate().toISOString()}`);
    const subs = (await adb.collection(`celebrations/${r.data.id}/subEvents`).get()).docs;
    const h = subs.find((d) => d.get('name') === 'Haldi'), rc = subs.find((d) => d.get('name') === 'Reception');
    if (h.get('timeTbd') || h.get('startsAt').toDate().toISOString() !== '2026-12-03T05:00:00.000Z' || h.get('place.en') !== 'Lake lawn') throw new Error(JSON.stringify(h.data()));
    if (!rc.get('timeTbd') || rc.get('place.en') !== 'Udaipur') throw new Error(JSON.stringify(rc.data()));
  });
  await expectOk('a bad admin phone number is refused', async () => {
    const e = await nehal.call('createCelebration', { couple: ['A', 'B'], city: 'Goa', startsAt: new Date(2026, 11, 5).toISOString(), functions: [], adminPhones: ['98765'] }).then(() => null, (x) => x);
    if (!String(e?.message).startsWith('phone')) throw new Error(String(e?.message ?? 'allowed'));
  });
  await expectOk('both names of the Couple are required', async () => {
    const e = await nehal.call('createCelebration', { couple: ['Riya', ' '], city: 'Goa', startsAt: new Date(2026, 11, 5).toISOString(), functions: [], adminPhones: [] }).then(() => null, (x) => x);
    if (!String(e?.message).startsWith('couple')) throw new Error(String(e?.message ?? 'allowed'));
  });
  console.log('\nEditing a Wedding (updateWedding)');
  const edit = await nehal.call('createCelebration', { couple: ['Isha', 'Om'], city: 'Pune', startsAt: '2026-12-02T18:30:00.000Z', endsAt: '2026-12-04T18:29:00.000Z',
    functions: [{ name: 'Haldi', startsAt: '2026-12-03T05:00:00.000Z', venue: 'Lawn' }, 'Mehendi', 'Pheras'], adminPhones: [] });
  const EID = edit.data.id;
  await new Promise((r) => setTimeout(r, 2000)); // let the new functions' translate triggers finish first
  const subsOf = async () => Object.fromEntries((await adb.collection(`celebrations/${EID}/subEvents`).get()).docs.map((d) => [d.get('name'), d]));
  const orig = await subsOf();
  await nehal.call('issueGatePasses', { weddingId: EID, count: 2 });
  const passCount = (await adb.collection('gatePasses').where('weddingId', '==', EID).get()).size;
  await adb.doc(`celebrations/${EID}/photos/p1`).set({ subEventId: orig.Pheras.id, url: 'x', state: 'visible', private: false, uploaderId: 'nehal', takenAt: admin.fs.Timestamp.now() });
  const req = (over = {}) => ({ weddingId: EID, couple: ['Isha', 'Om'], city: 'Pune', startsAt: '2026-12-02T18:30:00.000Z', endsAt: '2026-12-04T18:29:00.000Z',
    functions: [{ name: 'Haldi', startsAt: '2026-12-03T05:00:00.000Z', venue: 'Lawn' }, { name: 'Mehendi', venue: '' }, { name: 'Pheras', venue: '' }], adminPhones: [], ...over });
  await expectOk('changes the dates, names and city', async () => {
    await nehal.call('updateWedding', req({ couple: ['Isha', 'Omkar'], city: 'Goa', endsAt: '2026-12-05T18:29:00.000Z' }));
    const w = await adb.doc(`celebrations/${EID}`).get();
    if (w.get('title.en') !== 'Isha & Omkar' || w.get('city.en') !== 'Goa' || w.get('endsAt').toDate().toISOString() !== '2026-12-05T18:29:00.000Z') throw new Error(JSON.stringify(w.data()));
  });
  await expectOk("changes a function's time and venue, keeping the same function", async () => {
    await nehal.call('updateWedding', req({ functions: [{ name: 'Haldi', startsAt: '2026-12-03T08:30:00.000Z', venue: 'Pool' }, { name: 'Mehendi', venue: '' }, { name: 'Pheras', venue: '' }] }));
    const h = (await subsOf()).Haldi;
    if (h.id !== orig.Haldi.id || h.get('timeTbd') || h.get('startsAt').toDate().toISOString() !== '2026-12-03T08:30:00.000Z' || h.get('place.en') !== 'Pool') throw new Error(JSON.stringify(h.data()));
  });
  await expectOk('adds a newly ticked function', async () => {
    await nehal.call('updateWedding', req({ functions: [...req().functions, { name: 'Sangeet', startsAt: '2026-12-04T14:00:00.000Z', venue: 'Hall' }] }));
    const s = (await subsOf()).Sangeet;
    if (!s || s.get('timeTbd') || s.get('photoCount') !== 0) throw new Error('no Sangeet');
  });
  await expectOk('removes an unticked function with no photos', async () => {
    await nehal.call('updateWedding', req({ functions: req().functions.filter((f) => f.name !== 'Mehendi') }));
    const s = await subsOf();
    if (s.Mehendi || s.Sangeet) throw new Error(Object.keys(s).join());
  });
  await expectOk('refuses to remove a function that has photos, naming it', async () => {
    const e = await nehal.call('updateWedding', req({ functions: [req().functions[0]] })).then(() => null, (x) => x);
    if (!String(e?.message).startsWith('has_photos:Pheras')) throw new Error(String(e?.message ?? 'allowed'));
    if (!(await subsOf()).Pheras) throw new Error('Pheras removed');
  });
  await expectOk('refuses a function outside the Wedding dates, naming it', async () => {
    const e = await nehal.call('updateWedding', req({ functions: [{ name: 'Haldi', startsAt: '2026-12-09T05:00:00.000Z', venue: '' }, { name: 'Pheras', venue: '' }] })).then(() => null, (x) => x);
    if (!String(e?.message).startsWith('outside:Haldi')) throw new Error(String(e?.message ?? 'allowed'));
  });
  await expectOk('keeps photos and Gate passes; the join preview follows the edit', async () => {
    if (!(await adb.doc(`celebrations/${EID}/photos/p1`).get()).exists) throw new Error('photo gone');
    if ((await adb.collection('gatePasses').where('weddingId', '==', EID).get()).size !== passCount) throw new Error('passes changed');
    await until('the join preview to follow the edit', async () => { // the preview trigger runs after the edit
      const pv = await adb.doc(`invitePreviews/${EID}`).get();
      return pv.get('title.en') === 'Isha & Om' && pv.get('subEventCount') === 2;
    });
  });
  await expectOk('adds an admin by phone', async () => {
    await nehal.call('updateWedding', req({ adminPhones: ['+919844444444'] }));
    const ms = await adb.collection(`celebrations/${EID}/members`).where('role', '==', 'admin').get();
    if (ms.size !== 2) throw new Error(`admins ${ms.size}`);
  });
  await expectOk('an admin left off the list becomes a Guest; the Representative stays admin', async () => {
    await nehal.call('updateWedding', req());
    const ms = (await adb.collection(`celebrations/${EID}/members`).get()).docs;
    const roles = Object.fromEntries(ms.map((m) => [m.get('phone') || m.id, m.get('role')]));
    if (roles['+919844444444'] !== 'guest' || ms.find((m) => m.id === 'nehal').get('role') !== 'admin') throw new Error(JSON.stringify(roles));
  });
  await expectDenied('another Representative cannot edit it', async () => (await as('other-rep', { representative: true })).call('updateWedding', req()));
  await expectDenied('a non-Representative cannot edit it', () => priya.call('updateWedding', req()));

  await expectOk('new event shows up in "My events" (collection-group query, as the app does)', async () => {
    const s = await getDocs(query(collectionGroup(nehal.db, 'members'), where('uid', '==', 'nehal')));
    const ids = s.docs.map((d) => d.ref.parent.parent.id);
    if (!ids.includes(newId) || !ids.includes(CID)) throw new Error(`got ${ids}`);
  });
  await expectDenied('cannot list someone else\'s events', () => getDocs(query(collectionGroup(priya.db, 'members'), where('uid', '==', 'nehal'))));
  await expectOk('invite preview appears for the new event', async () => {
    await until('the invite preview', async () => (await adb.doc(`invitePreviews/${newId}`).get()).exists);
  });
  // All admins are equal (02cf3b9): 'coadmin' is a legacy value, and nobody can change their own role.
  await expectOk('makes Priya an admin', () => updateDoc(doc(nehal.db, `celebrations/${CID}/members/priya`), { role: 'admin' }));
  await expectDenied('cannot give the legacy coadmin role', () => updateDoc(doc(nehal.db, `celebrations/${CID}/members/priya`), { role: 'coadmin' }));
  await expectDenied('cannot change his own role', () => updateDoc(doc(nehal.db, `celebrations/${CID}/members/nehal`), { role: 'guest' }));
  await expectDenied('cannot remove himself', () => deleteDoc(doc(nehal.db, `celebrations/${CID}/members/nehal`)));
  await expectOk('makes Priya a Guest again', () => updateDoc(doc(nehal.db, `celebrations/${CID}/members/priya`), { role: 'guest' }));
  await expectOk('deletes then restores a photo; counters follow', async () => {
    const c0 = (await adb.doc(`celebrations/${CID}/subEvents/haldi`).get()).get('photoCount');
    const count = async () => (await adb.doc(`celebrations/${CID}/subEvents/haldi`).get()).get('photoCount');
    await updateDoc(doc(nehal.db, `celebrations/${CID}/photos/haldi-4`), { state: 'deleted', stateAt: serverTimestamp() });
    await until(`photoCount ${c0} -> ${c0 - 1} after delete`, async () => (await count()) === c0 - 1);
    await updateDoc(doc(nehal.db, `celebrations/${CID}/photos/haldi-4`), { state: 'visible', stateAt: serverTimestamp() });
    await until(`photoCount back to ${c0} after restore`, async () => (await count()) === c0);
  });
  await expectOk('permanently deletes a removed photo (purge)', async () => {
    await updateDoc(doc(nehal.db, `celebrations/${CID}/photos/haldi-5`), { state: 'deleted', stateAt: serverTimestamp() });
    await adb.doc('reverify/nehal').delete();
    await adb.doc('loginLimits/+919876543210').delete();
    const refused = await nehal.call('purgePhotos', { celebrationId: CID, photoIds: ['haldi-5'] }).then(() => 'allowed', (e) => String(e.message).split(' ')[0]);
    if (refused !== 'reverify') throw new Error(`purge without re-verify: ${refused}`);
    const rv = (await nehal.call('startReverify', {})).data;
    await nehal.call('devVerifyWaLogin', { loginId: rv.loginId, secret: rv.secret });
    if ((await nehal.call('checkReverify', { loginId: rv.loginId, secret: rv.secret })).data.status !== 'verified') throw new Error('re-verify failed');
    await nehal.call('purgePhotos', { celebrationId: CID, photoIds: ['haldi-5'] });
    if ((await adb.doc(`celebrations/${CID}/photos/haldi-5`).get()).exists) throw new Error('still there');
  });
  await expectOk('publishes the album; every member gets a notification', async () => {
    const r = await nehal.call('publishStory', { celebrationId: CID });
    const notes = await adb.collection('users/priya/notices').where('kind', '==', 'album').get();
    if (!r.data.notified || !notes.size) throw new Error('no notice');
    if (!(await adb.doc(`celebrations/${CID}`).get()).get('published')) throw new Error('not published');
  });
  await expectOk('reminds people who have not joined', async () => {
    const inv = await adb.collection(`celebrations/${CID}/invites`).where('joined', '==', false).get();
    const r = await nehal.call('remindInvites', { celebrationId: CID, inviteIds: inv.docs.map((d) => d.id) });
    if (r.data.sent !== inv.size) throw new Error(`sent ${r.data.sent}/${inv.size}`);
  });

  console.log('\nDownload permission (Rohan)');
  await expectOk('turning off "others can download" marks his photos noDownload, and back', async () => {
    const his = () => adb.collection(`celebrations/${CID}/photos`).where('uploaderId', '==', 'rohan').get();
    await setDoc(doc(rohan.db, 'users/rohan'), { prefs: { othersDownload: false } }, { merge: true });
    await until('his photos marked noDownload', async () => { const s1 = await his(); return s1.size && s1.docs.every((d) => d.get('noDownload') === true); });
    await setDoc(doc(rohan.db, 'users/rohan'), { prefs: { othersDownload: true } }, { merge: true });
    await until('noDownload cleared', async () => (await his()).docs.every((d) => d.get('noDownload') === false));
  });

  console.log('\nAccount deletion (stranger)');
  await expectOk('removes the person, their membership and auth user', async () => {
    await stranger.call('deleteAccount', {});
    const m = await adb.doc(`celebrations/${CID}/members/stranger`).get();
    const u = await admin.auth.getAuth().getUser('stranger').catch(() => null);
    if (m.exists || u) throw new Error('left behind');
  });

  console.log('\nFree WhatsApp login (webhook)');
  {
    const { createHmac } = await import('node:crypto');
    const { readFileSync } = await import('node:fs');
    const secrets = Object.fromEntries(readFileSync(new URL('../functions/.secret.local', import.meta.url), 'utf8')
      .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
    const hook = `http://127.0.0.1:${PORTS.functions}/${projectId}/asia-south1/waWebhook`;
    const phone = '+919812345670';
    const send = (from, text, secret = secrets.META_APP_SECRET) => {
      const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from, type: 'text', text: { body: text } }] } }] }] });
      const sig = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
      return fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig }, body });
    };
    await adb.doc(`loginLimits/${phone}`).delete();
    const guest = await as(null);
    const start = (await guest.call('startWaLogin', { phone, name: 'WA Guest' })).data;
    const check = () => guest.call('checkWaLogin', { loginId: start.loginId, secret: start.secret, name: 'WA Guest' }).then((r) => r.data);
    await expectOk('answers Meta\'s verify handshake, refuses a wrong token', async () => {
      const good = await fetch(`${hook}?hub.mode=subscribe&hub.verify_token=${secrets.META_VERIFY_TOKEN}&hub.challenge=42`);
      const badTok = await fetch(`${hook}?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42`);
      if (good.status !== 200 || (await good.text()) !== '42' || badTok.status !== 403) throw new Error(`${good.status}/${badTok.status}`);
    });
    await expectOk('refuses a message with a bad signature', async () => {
      const r = await send(phone.slice(1), `Sceno code ${start.code}`, 'wrong-secret');
      if (r.status !== 401 || (await check()).status !== 'pending') throw new Error(`status ${r.status}`);
    });
    await expectOk('ignores the code sent from a different number', async () => {
      const r = await send('919000000001', `Sceno code ${start.code}`);
      const j = await r.json();
      if (j.results[0] !== 'wrong_number' || (await check()).status !== 'pending') throw new Error(JSON.stringify(j));
    });
    await expectOk('signs in when the right number sends the code (once)', async () => {
      const j = await (await send(phone.slice(1), `Sceno code ${start.code}`)).json();
      if (j.results[0] !== 'verified') throw new Error(JSON.stringify(j));
      const c = await check();
      if (c.status !== 'verified' || !c.token) throw new Error('no token');
      const cred = await signInWithCustomToken(getAuth(guest.app), c.token);
      if ((await adb.doc(`users/${cred.user.uid}`).get()).get('phone') !== phone) throw new Error('no profile');
      const again = await check().then(() => 'ok', () => 'gone');
      if (again !== 'gone') throw new Error('token reusable');
    });
    await expectOk('allows 5 codes per phone per hour, then refuses with a wait time', async () => {
      const p2 = '+919812345671';
      await adb.doc(`loginLimits/${p2}`).delete();
      for (let i = 0; i < 4; i++) await guest.call('startWaLogin', { phone: p2, name: 'x' });
      await guest.call('sendOtp', { phone: p2, channel: 'whatsapp' }); // the typed-code fallback shares the limit
      const sixth = await guest.call('startWaLogin', { phone: p2, name: 'x' }).then(() => null, (e) => e);
      if (String(sixth?.message ?? '').split(' ')[0] !== 'hourly_limit' || !(sixth.details?.retryAfterSec > 0)) throw new Error(String(sixth?.message ?? 'allowed'));
      await adb.doc(`loginLimits/${p2}`).delete();
    });
    await deleteApp(guest.app);
  }

  console.log('\nGate pass (anonymous Guest with a Pass code)');
  {
    const rep = await as('nehal');
    let codes = [];
    await expectOk('an admin issues Pass codes for the Wedding', async () => {
      codes = (await rep.call('issueGatePasses', { weddingId: CID, count: 2 })).data.codes;
      if (codes.length !== 2 || codes.some((c) => !/^[A-Z0-9]{8}$/.test(c))) throw new Error(JSON.stringify(codes));
    });
    await expectOk('an admin lists the Wedding\'s Pass codes', async () => {
      const got = (await rep.call('listGatePasses', { weddingId: CID })).data;
      if (!codes.every((c) => got.personal.some((p) => p.code === c)) || typeof got.card?.joined !== 'number') throw new Error(JSON.stringify(got));
    });
    await expectDenied('a Guest cannot list Pass codes', () => priya.call('listGatePasses', { weddingId: CID }));
    await expectDenied('a Guest cannot issue Pass codes', () => priya.call('issueGatePasses', { weddingId: CID, count: 1 }));
    const anon = await as();
    const { user } = await signInAnonymously(getAuth(anon.app));
    await expectOk('a bad Pass code is refused with bad_pass', async () => {
      const e = await anon.call('redeemGatePass', { passCode: 'ZZZZZZZZ' }).then(() => null, (x) => x);
      if (!String(e?.message).startsWith('bad_pass')) throw new Error(String(e?.message ?? 'allowed'));
    });
    await expectOk('a valid Pass code makes the anonymous caller a Guest and returns the Wedding id', async () => {
      const r = await anon.call('redeemGatePass', { passCode: codes[0].toLowerCase() });
      if (r.data.weddingId !== CID) throw new Error(JSON.stringify(r.data));
      const m = await adb.doc(`celebrations/${CID}/members/${user.uid}`).get();
      if (m.get('role') !== 'guest' || m.get('bio') !== null) throw new Error(JSON.stringify(m.data()));
    });
    await expectOk('redeeming the same Pass code again is harmless', async () => {
      const guests = async () => (await adb.doc(`celebrations/${CID}`).get()).get('stats.guests');
      const before = await guests();
      const r = await anon.call('redeemGatePass', { passCode: codes[0] });
      if (r.data.weddingId !== CID) throw new Error(JSON.stringify(r.data));
      if (await guests() !== before) throw new Error('counted twice');
    });
    await expectOk('the anonymous Guest uploads a photo', async () => {
      const pref = doc(collection(anon.db, `celebrations/${CID}/photos`));
      const path = `celebrations/${CID}/${user.uid}/${pref.id}.jpg`;
      await uploadBytes(ref(anon.st, path), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: 'image/jpeg' });
      await setDoc(pref, { subEventId: 'haldi', url: await getDownloadURL(ref(anon.st, path)), storagePath: path, width: 1, height: 1, takenAt: Timestamp.now(), uploaderId: user.uid, uploaderName: '', tags: [], state: 'pending', private: false, createdAt: serverTimestamp() });
    });

    console.log('\nBio download lock');
    const original = () => ref(anon.st, rohanOriginal);
    await expectDenied('a Guest without a Bio cannot read someone else\'s original', () => getDownloadURL(original()));
    await expectDenied('a Guest cannot write their own Bio directly', () => updateDoc(doc(anon.db, `celebrations/${CID}/members/${user.uid}`), { bio: { name: 'Asha' } }));
    await expectOk('completeBio refuses an empty name', async () => {
      const e = await anon.call('completeBio', { weddingId: CID, name: '  ' }).then(() => null, (x) => x);
      if (!String(e?.message).startsWith('bio_name')) throw new Error(String(e?.message ?? 'allowed'));
    });
    await expectOk('completeBio saves the Guest\'s Bio', async () => {
      await anon.call('completeBio', { weddingId: CID, name: ' Asha Rao ' });
      const m = await adb.doc(`celebrations/${CID}/members/${user.uid}`).get();
      if (m.get('bio')?.name !== 'Asha Rao' || m.get('name') !== 'Asha Rao') throw new Error(JSON.stringify(m.data()));
    });
    await expectOk('a Guest with a Bio reads someone else\'s original', () => getDownloadURL(original()));
    await expectOk('an admin without a Bio reads an original', () => getDownloadURL(ref(rep.st, rohanOriginal)));
    await expectDenied('a stranger cannot call completeBio for a Wedding', () => stranger.call('completeBio', { weddingId: CID, name: 'X' }));
    await expectDenied('a client cannot write a Gate pass', () => setDoc(doc(anon.db, 'gatePasses/HACKHACK'), { weddingId: CID }));
    for (const x of [rep, anon]) await deleteApp(x.app);
  }

  console.log('\nCard code and personal codes');
  {
    const rep = await as('nehal', { representative: true });
    const guest = async () => { const a = await as(); const { user } = await signInAnonymously(getAuth(a.app)); return Object.assign(a, { uid: user.uid }); };
    const g = await Promise.all([1, 2, 3, 4, 5].map(guest));
    const redeem = (x, passCode) => x.call('redeemGatePass', { passCode }).then((r) => r.data.weddingId, (e) => `error:${e.message}`);
    const list = async (weddingId) => (await rep.call('listGatePasses', { weddingId })).data;
    const W = (await rep.call('createCelebration', { couple: ['Tara', 'Kabir'], city: 'Delhi', startsAt: '2026-12-10T18:30:00.000Z', endsAt: '2026-12-11T18:29:00.000Z', functions: [], adminPhones: [] })).data.id;
    let card = '', personal = [];
    await expectOk('a new Wedding gets one card code; Issue more adds personal codes', async () => {
      const a = (await rep.call('issueGatePasses', { weddingId: W, count: 2 })).data;
      const b = (await rep.call('issueGatePasses', { weddingId: W, count: 1 })).data;
      card = a.cardCode; personal = [...a.codes, ...b.codes];
      const l = await list(W);
      if (!card || b.cardCode !== card || personal.length !== 3 || l.card?.code !== card || l.personal.length !== 3 || personal.includes(card)) throw new Error(JSON.stringify(l));
    });
    await expectOk('the card code lets several Guests in and counts them', async () => {
      for (const x of [g[0], g[1]]) if (await redeem(x, card) !== W) throw new Error('refused');
      const l = await list(W);
      if (l.card.joined !== 2) throw new Error(JSON.stringify(l.card));
    });
    await expectOk('a personal code works once, and is shown as Used', async () => {
      if (await redeem(g[2], personal[0]) !== W) throw new Error('refused');
      const p = (await list(W)).personal.find((x) => x.code === personal[0]);
      if (p.used !== true) throw new Error(JSON.stringify(p));
    });
    await expectOk('a used personal code is refused for a second Guest with pass_used', async () => {
      const r = await redeem(g[3], personal[0]);
      if (!r.startsWith('error:pass_used')) throw new Error(r);
      if ((await adb.doc(`celebrations/${W}/members/${g[3].uid}`).get()).exists) throw new Error('joined');
    });
    await expectOk('the same Guest redeeming their personal code again just opens the Wedding', async () => {
      if (await redeem(g[2], personal[0]) !== W) throw new Error('refused');
    });
    await expectOk("a used personal code shows the Guest's name once they have a Bio", async () => {
      await g[2].call('completeBio', { weddingId: W, name: 'Zoya Ali' });
      const p = (await list(W)).personal.find((x) => x.code === personal[0]);
      if (p.usedByName !== 'Zoya Ali') throw new Error(JSON.stringify(p));
    });
    await expectDenied('a Guest cannot change the card code', () => g[0].call('changeCardCode', { weddingId: W }));
    await expectOk('Change card code turns the old card code off', async () => {
      const next = (await rep.call('changeCardCode', { weddingId: W })).data.cardCode;
      if (!next || next === card) throw new Error(next);
      const r = await redeem(g[4], card);
      if (!r.startsWith('error:pass_off')) throw new Error(r);
      if (await redeem(g[4], next) !== W) throw new Error('new code refused');
      const l = await list(W);
      if (l.card.code !== next || l.card.joined !== 1) throw new Error(JSON.stringify(l.card));
    });
    let reqCode = '';
    await expectOk('a Guest with a used or turned-off code asks for a new one, and it reaches the admins', async () => {
      await g[3].call('requestPassCode', { passCode: personal[0], phone: '98765 43210' });
      await g[3].call('requestPassCode', { passCode: card, phone: '+919876543210' });
      const rs = (await rep.call('listCodeRequests', { weddingId: W })).data;
      const used = rs.find((r) => r.reason === 'used'), off = rs.find((r) => r.reason === 'off');
      if (rs.length !== 2 || used?.phone !== '9876543210' || off?.phone !== '+919876543210' || rs.some((r) => r.status !== 'open')) throw new Error(JSON.stringify(rs));
    });
    await expectOk('a code request with a bad number or unknown code is refused', async () => {
      const a = await g[3].call('requestPassCode', { passCode: personal[0], phone: '123' }).then(() => 'ok', (e) => e.message);
      const b = await g[3].call('requestPassCode', { passCode: 'ZZZZZZZZ', phone: '9876543210' }).then(() => 'ok', (e) => e.message);
      if (!a.startsWith('bad_phone') || !b.startsWith('bad_pass')) throw new Error(`${a} / ${b}`);
    });
    await expectOk('a Guest can ask at most 3 times, and not for a code that still works', async () => {
      const fresh = (await rep.call('issueGatePasses', { weddingId: W, count: 1 })).data.codes[0];
      const w = await g[3].call('requestPassCode', { passCode: fresh, phone: '9876543210' }).then(() => 'ok', (e) => e.message);
      await g[3].call('requestPassCode', { passCode: card, phone: '9876543210' });
      const x = await g[3].call('requestPassCode', { passCode: card, phone: '9876543210' }).then(() => 'ok', (e) => e.message);
      if (!w.startsWith('pass_works') || !x.startsWith('too_many')) throw new Error(`${w} / ${x}`);
      const rs = (await rep.call('listCodeRequests', { weddingId: W })).data;
      if (rs.length !== 3) throw new Error(JSON.stringify(rs));
    });
    await expectDenied('a Guest cannot list code requests', () => g[3].call('listCodeRequests', { weddingId: W }));
    await expectOk('an admin answers a request with a new personal code that lets the Guest in', async () => {
      const id = (await rep.call('listCodeRequests', { weddingId: W })).data[0].id;
      const a = (await rep.call('answerCodeRequest', { weddingId: W, requestId: id })).data;
      const again = (await rep.call('answerCodeRequest', { weddingId: W, requestId: id })).data;
      reqCode = a.code;
      if (!/^[A-Z0-9]{8}$/.test(a.code) || again.code !== a.code) throw new Error(JSON.stringify([a, again]));
      if (a.text !== `Sceno has sent you a wedding invite code for the Tara & Kabir wedding on 11 Dec 2026. Your code: ${a.code}. Open https://sceno.app/${(await adb.doc(`celebrations/${W}`).get()).get("joinCode")}?p=${a.code} or enter it in the Sceno app.` || a.whatsapp !== false) throw new Error(a.text);
      const r = (await rep.call('listCodeRequests', { weddingId: W })).data.find((x) => x.id === id);
      if (r.status !== 'sent' || r.sentCode !== a.code) throw new Error(JSON.stringify(r));
      if (await redeem(g[3], reqCode) !== W) throw new Error('new code refused');
    });
    await expectDenied('a client cannot read code requests', () => getDocs(collection(g[3].db, 'codeRequests')));
    await expectOk('the migration makes the oldest pass the card and is safe to re-run', async () => {
      const M = 'legacy-codes';
      await adb.doc(`celebrations/${M}`).set({ kind: 'wedding', title: { en: 'Old' }, stats: { guests: 1 } });
      await adb.doc(`celebrations/${M}/members/olduser`).set({ uid: 'olduser', role: 'guest', gatePass: 'LEGACYB2', bio: null, name: '' });
      const at = (d) => admin.fs.Timestamp.fromDate(new Date(`2026-11-0${d}T00:00:00Z`));
      await adb.doc('gatePasses/LEGACYA2').set({ weddingId: M, createdAt: at(1), redemptions: 4 });
      await adb.doc('gatePasses/LEGACYB2').set({ weddingId: M, createdAt: at(2), redemptions: 1 });
      await adb.doc('gatePasses/LEGACYC2').set({ weddingId: M, createdAt: at(3), redemptions: 0 });
      const kinds = async () => (await Promise.all(['A', 'B', 'C'].map((x) => adb.doc(`gatePasses/LEGACY${x}2`).get()))).map((d) => `${d.get('kind')}:${d.get('usedBy') ?? ''}`).join();
      await migratePassKinds(adb);
      const first = await kinds();
      await migratePassKinds(adb);
      if (first !== 'card:,personal:olduser,personal:' || await kinds() !== first) throw new Error(`${first} / ${await kinds()}`);
    });
    for (const x of [rep, ...g]) await deleteApp(x.app);
  }

  console.log('\nPatrika (Staff writes, Guests read the published one)');
  {
    const staff = await as('staff-asha', { staff: true });
    const draft = (db) => doc(db, `celebrations/${CID}/patrika/draft`);
    const published = (db) => doc(db, `celebrations/${CID}/patrika/published`);
    const patrika = (status) => ({
      templateId: 'floral',
      song: { path: `patrika/${CID}/song.m4a`, startSec: 12 },
      photos: { hero: { path: `patrika/${CID}/hero.jpg`, crop: { x: 0, y: 0, w: 1, h: 1 } } },
      status, version: 1, publishedAt: status === 'published' ? Timestamp.now() : null,
    });
    await expectOk('Staff writes the draft and the published Patrika', async () => {
      await setDoc(draft(staff.db), patrika('draft'));
      await setDoc(published(staff.db), patrika('published'));
    });
    await expectOk('Staff upload a Patrika photo', () => uploadBytes(ref(staff.st, `patrika/${CID}/hero.jpg`), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: 'image/jpeg' }));
    await expectDenied('a Representative cannot write the Patrika', () => setDoc(draft(sunita.db), patrika('draft')));
    await expectDenied('a Guest cannot write the Patrika', () => setDoc(published(priya.db), patrika('published')));
    await expectDenied('a Representative cannot upload Patrika media', () => uploadBytes(ref(sunita.st, `patrika/${CID}/x.jpg`), new Uint8Array([1]), { contentType: 'image/jpeg' }));
    await expectOk('a Guest reads the published Patrika', async () => {
      const s = await getDoc(published(priya.db));
      if (s.get('templateId') !== 'floral') throw new Error(JSON.stringify(s.data()));
    });
    await expectDenied('a Guest cannot read the draft', () => getDoc(draft(priya.db)));
    await expectDenied('an outsider cannot read the published Patrika', async () => {
      const o = await as('patrika-outsider');
      try { await getDoc(published(o.db)); } finally { await deleteApp(o.app); }
    });

    console.log('\nPatrika preview and Staff setup (ticket 03)');
    await expectOk('Staff create a Wedding, and a Function keeps its Maps pin', async () => {
      const r = await staff.call('createCelebration', { couple: ['Tara', 'Neel'], city: 'Udaipur', startsAt: new Date(2026, 11, 20).toISOString(),
        functions: [{ name: 'Haldi', venue: 'Lake lawn', mapLink: 'https://maps.app.goo.gl/abc123' }], adminPhones: [] });
      const subs = await adb.collection(`celebrations/${r.data.id}/subEvents`).get();
      if (subs.docs[0]?.get('mapLink') !== 'https://maps.app.goo.gl/abc123') throw new Error(JSON.stringify(subs.docs.map((d) => d.data())));
    });
    await expectDenied('a Guest cannot make a Patrika preview', () => priya.call('createPatrikaPreview', { weddingId: CID }));
    let token = '';
    await expectOk('Staff make a preview token for the draft', async () => {
      ({ token } = (await staff.call('createPatrikaPreview', { weddingId: CID })).data);
      if (!token) throw new Error('no token');
    });
    await expectOk('anyone with the token opens the draft with the Wedding data and photo URLs, unpublished', async () => {
      const o = await as('patrika-previewer');
      try {
        const r = (await o.call('openPatrikaPreview', { token })).data;
        if (r.templateId !== 'floral' || !r.wedding?.title?.en || !Array.isArray(r.functions) || !/token=/.test(r.photos?.hero?.url ?? '')) throw new Error(JSON.stringify(r));
        if (r.song !== null) throw new Error('song file does not exist, so no song URL'); // only hero.jpg was uploaded
      } finally { await deleteApp(o.app); }
    });
    await expectOk('an expired or unknown preview token opens nothing', async () => {
      await adb.doc(`patrikaPreviews/${token}`).update({ expiresAt: admin.fs.Timestamp.fromMillis(Date.now() - 1000) });
      for (const t of [token, 'not-a-real-token-123']) {
        try { await staff.call('openPatrikaPreview', { token: t }); throw new Error(`opened ${t}`); }
        catch (e) { if (!/not-found/.test(String(e.code ?? e.message))) throw e; }
      }
    });
    await expectDenied('no client reads preview tokens directly', () => getDoc(doc(staff.db, `patrikaPreviews/${token}`)));
    await deleteApp(staff.app);
  }

  console.log('\nWedding account (its own Google account, photos copied to its Drive)');
  {
    const bucket = requireFn('firebase-admin/storage').getStorage().bucket('demo-sceno.appspot.com');
    const rep = await as('nehal', { representative: true });
    const W = (await rep.call('createCelebration', { couple: ['Zoya', 'Arjun'], city: 'Goa', startsAt: '2026-12-10T18:30:00.000Z', endsAt: '2026-12-11T18:29:00.000Z', functions: ['Haldi'], adminPhones: [] })).data.id;
    let acct;
    await expectOk('setting up a Wedding makes its account, named after the Couple, with a Firebase user', async () => {
      acct = await until('the account', async () => { const s = await adb.doc(`weddingAccounts/${W}`).get(); return s.get('status') === 'ready' && s.data(); });
      if (!/^zoya\.arjun\d*@weddings\.sceno\.test$/.test(acct.email)) throw new Error(acct.email);
      const u = await admin.auth.getAuth().getUserByEmail(acct.email);
      if (u.customClaims?.weddingAccount !== W || u.uid !== acct.uid) throw new Error(JSON.stringify(u.customClaims));
    });
    const haldi = (await adb.collection(`celebrations/${W}/subEvents`).get()).docs[0].id;
    const path = `celebrations/${W}/nehal/acct-p1.jpg`;
    const jpeg = await requireFn('sharp')({ create: { width: 8, height: 8, channels: 3, background: '#7A1E2C' } }).jpeg().toBuffer();
    await bucket.file(path).save(jpeg, { contentType: 'image/jpeg' });
    await adb.doc(`celebrations/${W}/photos/acct-p1`).set({ subEventId: haldi, storagePath: path, url: '', width: 8, height: 8, takenAt: admin.fs.Timestamp.fromDate(new Date('2026-12-10T19:10:00Z')),
      uploaderId: 'nehal', uploaderName: 'Nehal', tags: [], state: 'visible', private: false });
    let copy;
    await expectOk('a new photo is copied into its Drive, in the Function folder, once', async () => {
      copy = await until('the copy', async () => { const c = await adb.doc(`weddingAccounts/${W}/copies/acct-p1`).get(); return c.get('state') === 'done' && c.data(); });
      if (!copy.driveFileId.includes('/Haldi/') || !copy.driveFileId.endsWith('2026-12-11 00.40 Nehal acct-p1.jpg')) throw new Error(copy.driveFileId);
      const [ok] = await bucket.file(copy.driveFileId).exists(); if (!ok) throw new Error('no file in the Drive');
      if ((await adb.doc(`weddingAccounts/${W}`).get()).get('copied') !== 1) throw new Error('copied count');
    });
    await expectOk('deleting the photo in Sceno keeps the copy', async () => {
      await adb.doc(`celebrations/${W}/photos/acct-p1`).update({ state: 'deleted' });
      await bucket.file(path).delete();
      await new Promise((r) => setTimeout(r, 1500));
      const [ok] = await bucket.file(copy.driveFileId).exists(); if (!ok) throw new Error('copy gone');
    });
    await expectOk('the Representative reads the account', () => getDoc(doc(rep.db, `weddingAccounts/${W}`)));
    await expectDenied('a Guest cannot read it', () => getDoc(doc(priya.db, `weddingAccounts/${W}`)));
    await expectDenied('nobody reads the address claims', () => getDoc(doc(rep.db, `weddingAccountEmails/zoya.arjun`)));
    const other = await as('other-rep', { representative: true });
    await expectDenied('another Representative cannot make its password', () => other.call('newWeddingAccountPassword', { weddingId: W }));
    await expectOk('the Representative makes a temporary password, returned once and never stored', async () => {
      const r = (await rep.call('newWeddingAccountPassword', { weddingId: W })).data;
      if (r.email !== acct.email || !/^[A-Za-z0-9]{14}$/.test(r.password)) throw new Error(JSON.stringify(r));
      const stored = JSON.stringify((await adb.doc(`weddingAccounts/${W}`).get()).data());
      if (stored.includes(r.password)) throw new Error('password stored');
    });
    await expectOk('a Wedding from before accounts gets one from the website button (Staff)', async () => {
      const staff = await as('acct-staff', { staff: true });
      try {
        const r = (await staff.call('setUpWeddingAccount', { weddingId: CID })).data;
        const s = await adb.doc(`weddingAccounts/${CID}`).get();
        if (r.status !== 'ready' || !/^aarav\.meera\d*@/.test(s.get('email'))) throw new Error(JSON.stringify([r, s.data()]));
      } finally { await deleteApp(staff.app); }
    });
    for (const x of [rep, other]) await deleteApp(x.app);
  }

  for (const x of [priya, sunita, stranger, rohan, nehal]) await deleteApp(x.app);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
