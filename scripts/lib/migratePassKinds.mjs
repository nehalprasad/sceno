/**
 * Ticket 12 migration: every Gate pass gets a kind. In each Wedding with no card pass yet,
 * the oldest pass becomes the card pass and the rest become personal. A personal pass that
 * was already redeemed records a Guest who used it. Passes that already have a kind
 * are left alone, so running it twice changes nothing.
 * @param {import('firebase-admin/firestore').Firestore} db
 * @returns {Promise<number>} how many passes it changed
 */
export async function migratePassKinds(db) {
  const byWedding = new Map();
  for (const d of (await db.collection('gatePasses').get()).docs) {
    const w = d.get('weddingId');
    if (!byWedding.has(w)) byWedding.set(w, []);
    byWedding.get(w).push(d);
  }
  let changed = 0;
  for (const [weddingId, passes] of byWedding) {
    const todo = passes.filter((d) => !d.get('kind'))
      .sort((a, b) => (a.get('createdAt')?.toMillis?.() ?? 0) - (b.get('createdAt')?.toMillis?.() ?? 0));
    let hasCard = passes.some((d) => d.get('kind') === 'card' && !d.get('off'));
    for (const d of todo) {
      if (!hasCard) { await d.ref.update({ kind: 'card' }); hasCard = true; changed++; continue; }
      const patch = { kind: 'personal' };
      if ((d.get('redemptions') ?? 0) > 0) {
        const m = await db.collection(`celebrations/${weddingId}/members`).where('gatePass', '==', d.id).limit(1).get();
        // Already redeemed: it stays used even when its Guest can't be found ('unknown').
        Object.assign(patch, { usedBy: m.empty ? 'unknown' : m.docs[0].id, usedAt: (m.empty ? null : m.docs[0].get('joinedAt')) ?? d.get('createdAt') ?? null });
      }
      await d.ref.update(patch);
      changed++;
    }
  }
  return changed;
}
