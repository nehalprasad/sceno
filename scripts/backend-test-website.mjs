/**
 * What a Representative does with photos and Guests on the website (admin/, ticket v2/10), against the emulators.
 * Uses its own Wedding, so it runs alongside backend-test.mjs: `npm run test:backend` or `npm run test:backend:clean` runs both.
 */
import { deleteApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, setLogLevel, Timestamp, updateDoc, where } from 'firebase/firestore';
import { adb, admin, as, expectDenied, expectOk, finish, until } from './lib/backendKit.mjs';

setLogLevel('silent'); // expected denials would otherwise print as errors
console.log('\nRepresentative on the website: photos and Guests');
const EMAIL = 'mod-rep@sceno.test', PASSWORD = 'mod-rep-pass-1';
await admin.auth.getAuth().createUser({ uid: 'mod-rep', email: EMAIL, password: PASSWORD }).catch(() => {});
await admin.auth.getAuth().setCustomUserClaims('mod-rep', { representative: true });
const rep = await as();
await signInWithEmailAndPassword(getAuth(rep.app), EMAIL, PASSWORD);
const W = (await rep.call('createCelebration', { couple: ['Ira', 'Neel'], city: 'Pune', startsAt: '2026-12-10T18:30:00.000Z', endsAt: '2026-12-11T18:29:00.000Z', functions: ['Haldi', 'Pheras'], private: true, adminPhones: ['+919812312312'] })).data.id;
const wref = adb.doc(`celebrations/${W}`);
const stat = async (k) => (await wref.get()).get(`stats.${k}`);
// Ticket 11 stops making Representatives members: everything below must work without them being in the Wedding.
await expectOk('leaving a Wedding lowers its Guest count', async () => {
  await wref.collection('members').doc('mod-rep').delete();
  await until('the count', async () => (await stat('guests')) === 1);
});
const subs = (await wref.collection('subEvents').get()).docs;
const [haldi, pheras] = ['Haldi', 'Pheras'].map((n) => subs.find((d) => d.get('name') === n).id);
const guest = await as('mod-guest'), other = await as('mod-other-rep', { representative: true }), plain = await as('mod-nobody');
await guest.call('joinCelebration', { celebrationId: W });
const photos = (x) => collection(x.db, `celebrations/${W}/photos`);
const photo = (x, id) => doc(x.db, `celebrations/${W}/photos/${id}`);
const saved = (id) => wref.collection('photos').doc(id).get();
const add = (id, state) => setDoc(photo(guest, id), { subEventId: haldi, url: 'https://picsum.photos/8', uploaderId: 'mod-guest', uploaderName: 'Mod Guest', takenAt: Timestamp.now(), tags: [], state, private: false });
const set = (x, id, state) => updateDoc(photo(x, id), { state, stateAt: serverTimestamp() });
/** Waits for "photos in the Wedding, in Haldi, by the Guest". */
const counts = (what, want) => until(`${what}: ${want}`, async () => {
  const [w, s, m] = await Promise.all([wref.get(), wref.collection('subEvents').doc(haldi).get(), wref.collection('members').doc('mod-guest').get()]);
  return [w.get('stats.photos'), s.get('photoCount'), m.get('uploads')].join() === want;
});

await add('p1', 'visible');
await wref.collection('photos').doc('family').set({ subEventId: pheras, url: '', uploaderId: 'x', takenAt: admin.fs.Timestamp.now(), state: 'visible', private: true });
await counts('first photos', '2,1,1');
await expectOk('reads the Wedding, its Functions, Guests and every photo', async () => {
  if (!(await getDoc(doc(rep.db, `celebrations/${W}`))).exists()) throw new Error('wedding');
  if ((await getDocs(collection(rep.db, `celebrations/${W}/subEvents`))).size !== 2) throw new Error('functions');
  if ((await getDocs(collection(rep.db, `celebrations/${W}/members`))).size !== 2) throw new Error('members');
  const s = await getDocs(query(photos(rep), where('subEventId', '==', pheras), where('state', '==', 'visible'), orderBy('takenAt'), limit(60)));
  if (s.size !== 1) throw new Error('family-only photos');
});
await expectDenied('another Representative cannot read its photos', () => getDocs(query(photos(other), where('state', '==', 'visible'))));
await expectDenied('another Representative cannot read its Guests', () => getDocs(collection(other.db, `celebrations/${W}/members`)));
await expectDenied('another Representative cannot hide a photo', () => set(other, 'p1', 'hidden'));
await expectDenied('another Representative cannot hold uploads', () => updateDoc(doc(other.db, `celebrations/${W}`), { holdUploads: true }));
await expectDenied('another Representative cannot remove a Guest', () => deleteDoc(doc(other.db, `celebrations/${W}/members/mod-guest`)));
await expectDenied('another Representative cannot delete photos forever', () => other.call('purgePhotos', { celebrationId: W, photoIds: ['p1'] }));
await expectDenied('someone without the claim cannot read its photos', () => getDocs(query(photos(plain), where('state', '==', 'visible'))));
await expectDenied('a Guest cannot hide a photo', () => set(guest, 'p1', 'hidden'));
await expectDenied('cannot change anything else on a photo', () => updateDoc(photo(rep, 'p1'), { uploaderName: 'x' }));
await expectDenied('cannot backdate a delete', () => updateDoc(photo(rep, 'p1'), { state: 'deleted', stateAt: Timestamp.fromMillis(0) }));
await expectDenied('cannot edit the Wedding directly, only hold uploads', () => updateDoc(doc(rep.db, `celebrations/${W}`), { holdUploads: true, title: { en: 'x' } }));

await expectOk('hides, deletes and restores a photo; counters follow', async () => {
  await set(rep, 'p1', 'hidden'); await counts('hidden', '1,0,1');
  await set(rep, 'p1', 'deleted');
  const removed = await getDocs(query(photos(rep), where('state', 'in', ['deleted', 'hidden'])));
  if (removed.docs.map((d) => d.id).join() !== 'p1') throw new Error('removed list');
  await set(rep, 'p1', 'visible'); await counts('restored', '2,1,1');
});
await expectOk('holds uploads for approval', () => updateDoc(doc(rep.db, `celebrations/${W}`), { holdUploads: true }));
await expectDenied('a Guest can no longer publish straight away', () => add('p2', 'visible'));
await expectOk('approves a waiting photo; it counts then', async () => {
  await add('p2', 'pending');
  if ((await getCountFromServer(query(photos(rep), where('state', '==', 'pending')))).data().count !== 1) throw new Error('waiting count');
  await set(rep, 'p2', 'visible'); await counts('approved', '3,2,2');
});
await expectOk('rejects a waiting photo; restoring it counts it once', async () => {
  await add('p3', 'pending'); await set(rep, 'p3', 'deleted');
  await until('marked uncounted', async () => (await saved('p3')).get('uncounted'));
  await set(rep, 'p3', 'visible'); await counts('restored', '4,3,3');
  await until('mark cleared', async () => (await saved('p3')).get('uncounted') === undefined);
  await set(rep, 'p3', 'hidden'); await counts('hidden', '3,2,3');
  await set(rep, 'p3', 'visible'); await counts('restored again', '4,3,3');
});
await expectOk('deletes forever only with a password typed in the last 5 minutes', async () => {
  await set(rep, 'p1', 'deleted');
  const custom = await as('mod-rep', { representative: true }); // the same person, signed in without the password
  const refused = await custom.call('purgePhotos', { celebrationId: W, photoIds: ['p1'] }).then(() => 'allowed', (e) => String(e.message).split(' ')[0]);
  await deleteApp(custom.app);
  if (refused !== 'reverify') throw new Error(`without a password: ${refused}`);
  await rep.call('purgePhotos', { celebrationId: W, photoIds: ['p1', 'p2'] });
  if ((await saved('p1')).exists) throw new Error('p1 still there');
  if (!(await saved('p2')).exists) throw new Error('a visible photo was deleted');
});
const adminUid = (await wref.collection('members').where('role', '==', 'admin').get()).docs[0].id;
await expectDenied('cannot remove an admin here', () => deleteDoc(doc(rep.db, `celebrations/${W}/members/${adminUid}`)));
await expectOk('removes a Guest; their photos stay', async () => {
  await deleteDoc(doc(rep.db, `celebrations/${W}/members/mod-guest`));
  await until('the Guest count', async () => (await stat('guests')) === 1);
  if (!(await saved('p2')).exists) throw new Error('photo gone');
});
await expectDenied('the removed Guest cannot read the Wedding', () => getDoc(doc(guest.db, `celebrations/${W}`)));
for (const x of [rep, guest, other, plain]) await deleteApp(x.app);
finish();
