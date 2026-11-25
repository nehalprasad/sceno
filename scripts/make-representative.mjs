/**
 * Makes the person with this email a Representative (Auth custom claim `representative: true`).
 * Only Representatives can create a Wedding (createCelebration).
 *   node scripts/make-representative.mjs rep@example.com            (emulators; creates the person if new)
 *   GCLOUD_PROJECT=<project> node scripts/make-representative.mjs rep@example.com   (real; they must exist)
 * They need to sign in again (or wait up to an hour) before the claim reaches their ID token.
 */
import { admin, emulated } from './lib/target.mjs';

const email = process.argv[2];
if (!email || !email.includes('@')) { console.error('Usage: node scripts/make-representative.mjs <email>'); process.exit(2); }
const auth = admin.auth.getAuth();
const user = await auth.getUserByEmail(email).catch((e) => {
  if (emulated && e.code === 'auth/user-not-found') return auth.createUser({ email });
  throw e;
});
await auth.setCustomUserClaims(user.uid, { ...user.customClaims, representative: true });
console.log(`${email} (${user.uid}) is a Representative.`);
process.exit(0);
