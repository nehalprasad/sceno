/**
 * One-off (ticket v2/11): turns the app's admins into Family and keeps their numbers as the Couple's contact numbers.
 * Run it straight after deploying the functions and rules. Safe to run again.
 *   node scripts/migrate-app-admins.mjs
 * Emulators by default. For a real project set GCLOUD_PROJECT and GOOGLE_APPLICATION_CREDENTIALS.
 */
import { admin } from './lib/target.mjs';
import { migrateAppAdmins } from './lib/migrateAppAdmins.mjs';

const { changed, noRepresentative } = await migrateAppAdmins(admin.fs.getFirestore());
console.log(`Changed ${changed} member(s).`);
if (noRepresentative.length) console.log(`No Representative, so nobody can run these on the website: ${noRepresentative.join(', ')}`);
process.exit(0);
