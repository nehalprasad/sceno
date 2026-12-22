/**
 * Ticket v2/11 migration: the app has no admins any more. In every Wedding, members who were admins become
 * Family, so they still see what they saw, and their phone numbers move to the Couple's contact numbers.
 * The Representative runs the Wedding from the website, so their own membership goes (kept as Family if they added photos).
 * Members who are already Guest or Family are left alone, so running it twice changes nothing.
 * @param {import('firebase-admin/firestore').Firestore} db
 * @returns {Promise<{ changed: number, noRepresentative: string[] }>} members changed, and Weddings nobody can run on the website
 */
export async function migrateAppAdmins(db) {
  let changed = 0;
  const noRepresentative = [];
  for (const w of (await db.collection('celebrations').get()).docs) {
    const rep = w.get('representativeId');
    if (!rep) noRepresentative.push(w.id);
    const admins = (await w.ref.collection('members').where('role', 'in', ['admin', 'coadmin']).get()).docs;
    if (!admins.length) continue;
    const contact = w.ref.collection('private').doc('contact');
    const b = db.batch();
    const had = (await contact.get()).get('couplePhones') ?? [];
    const phones = admins.filter((m) => m.id !== rep).map((m) => m.get('phone')).filter(Boolean);
    b.set(contact, { couplePhones: [...new Set([...had, ...phones])] }, { merge: true });
    for (const m of admins) {
      if (m.id === rep && !m.get('uploads')) b.delete(m.ref); // onMemberRemoved lowers the Guest count
      else b.update(m.ref, { role: 'family' });
    }
    await b.commit();
    changed += admins.length;
  }
  return { changed, noRepresentative };
}
