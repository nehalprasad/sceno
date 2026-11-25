/**
 * One-off (ticket 12): gives every Gate pass a kind, card or personal. Safe to run again.
 *   node scripts/migrate-pass-kinds.mjs
 * Emulators by default. For a real project set GCLOUD_PROJECT and GOOGLE_APPLICATION_CREDENTIALS.
 */
import { admin } from './lib/target.mjs';
import { migratePassKinds } from './lib/migratePassKinds.mjs';

const n = await migratePassKinds(admin.fs.getFirestore());
console.log(`Gave ${n} Gate pass(es) a kind.`);
process.exit(0);
