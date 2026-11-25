/**
 * A Representative creates a Wedding from the command line, until the web tool exists (decision 09).
 * It signs in as the Representative, calls createCelebration, then issueGatePasses, and prints
 * the Wedding id and its Pass codes.
 *
 *   node scripts/create-wedding.mjs --as rep@example.com --couple "Riya,Dev" --date 2026-12-03 \
 *     --city Goa --functions "Haldi,Sangeet,Pheras" --admins "+919811111111,+919822222222" [--passes 10] [--private]
 *
 * Emulators by default. For a real project set GCLOUD_PROJECT, GOOGLE_APPLICATION_CREDENTIALS and FIREBASE_API_KEY.
 * Functions: Mehendi, Haldi, Sangeet, Pheras, Reception (none = one "Wedding day").
 */
import { parseArgs } from 'node:util';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { admin, emulated, projectId } from './lib/target.mjs';

const USAGE = 'Usage: node scripts/create-wedding.mjs --as <email> --couple "Name,Name" --date YYYY-MM-DD --city <city> [--functions "Haldi,Pheras"] [--admins "+91…,+91…"] [--passes 10] [--private]';
const { values: v } = parseArgs({ options: {
  as: { type: 'string' }, couple: { type: 'string' }, date: { type: 'string' }, city: { type: 'string' },
  functions: { type: 'string', default: '' }, admins: { type: 'string', default: '' }, passes: { type: 'string', default: '10' },
  private: { type: 'boolean', default: false },
} });
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const day = /^\d{4}-\d{2}-\d{2}$/.test(v.date ?? '') ? new Date(`${v.date}T00:00:00+05:30`) : null;
const passes = Number(v.passes);
if (!v.as || !v.couple || list(v.couple).length !== 2 || !day || !v.city || !Number.isInteger(passes) || passes < 1) {
  console.error(USAGE); process.exit(2);
}
const apiKey = emulated ? 'demo-key' : process.env.FIREBASE_API_KEY;
if (!apiKey) { console.error('Set FIREBASE_API_KEY for a real project.'); process.exit(2); }

const rep = await admin.auth.getAuth().getUserByEmail(v.as);
if (rep.customClaims?.representative !== true) { console.error(`${v.as} is not a Representative. Run scripts/make-representative.mjs first.`); process.exit(1); }

const app = initializeApp({ apiKey, projectId });
const auth = getAuth(app);
const fns = getFunctions(app, 'asia-south1');
if (emulated) { connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true }); connectFunctionsEmulator(fns, '127.0.0.1', 5011); }
await signInWithCustomToken(auth, await admin.auth.getAuth().createCustomToken(rep.uid));
const call = (name, data) => httpsCallable(fns, name)(data).then((r) => r.data);

try {
  const { id } = await call('createCelebration', {
    couple: list(v.couple), city: v.city, private: v.private, functions: list(v.functions), adminPhones: list(v.admins),
    startsAt: day.toISOString(), endsAt: new Date(day.getTime() + 86400000 - 60000).toISOString(), // 11:59 PM IST that day
  });
  const { codes } = await call('issueGatePasses', { weddingId: id, count: passes });
  console.log(`Wedding id: ${id}`);
  console.log(`Pass codes (${codes.length}):`);
  for (const c of codes) console.log(`  ${c}`);
  process.exit(0);
} catch (e) {
  console.error(`Failed: ${e.message}`);
  process.exit(1);
}
