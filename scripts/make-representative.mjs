/**
 * Makes the person with this email a Representative (Auth custom claim `representative: true`).
 * Only Representatives can create a Wedding (createCelebration).
 *   node scripts/make-representative.mjs rep@example.com [password] (emulators; creates the person if new)
 *   GCLOUD_PROJECT=<project> node scripts/make-representative.mjs rep@example.com   (real; they must exist)
 * A password (6+ characters) lets them sign in to the Representative website (admin/) with email and password.
 * They need to sign in again (or wait up to an hour) before the claim reaches their ID token.
 */
import { admin, emulated } from './lib/target.mjs';

const [email, password] = process.argv.slice(2);
if (!email || !email.includes('@') || (password && password.length < 6)) { console.error('Usage: node scripts/make-representative.mjs <email> [password, 6+ characters]'); process.exit(2); }
const auth = admin.auth.getAuth();
const user = await auth.getUserByEmail(email).catch((e) => {
  if (emulated && e.code === 'auth/user-not-found') return auth.createUser({ email, password });
  throw e;
});
if (password) await auth.updateUser(user.uid, { password });
await auth.setCustomUserClaims(user.uid, { ...user.customClaims, representative: true });
console.log(`${email} (${user.uid}) is a Representative.`);
process.exit(0);
