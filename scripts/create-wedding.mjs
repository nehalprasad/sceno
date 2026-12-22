/**
 * A Representative creates a Wedding from the command line (the website in admin/ does the same).
 * It signs in as the Representative and runs shared/wedding.mjs (createCelebration, then
 * issueGatePasses), and prints the Wedding id, its card code and its personal codes.
 *
 *   node scripts/create-wedding.mjs --as rep@example.com --couple "Riya,Dev" --date 2026-12-03 [--to 2026-12-05] \
 *     --city Goa --functions "Haldi,Sangeet,Pheras" --phones "+919811111111,+919822222222" [--passes 10] [--private]
 *   --phones is the Couple's phone numbers, only for contacting them.
 *   --passes is how many one-time personal codes to issue (0 for none); the card code always comes.
 *
 * Emulators by default. For a real project set GCLOUD_PROJECT, GOOGLE_APPLICATION_CREDENTIALS and FIREBASE_API_KEY.
 * Functions: any of FUNCTIONS in shared/wedding.mjs (none = one "Wedding day").
 */
import { parseArgs } from 'node:util';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { admin, emulated, projectId } from './lib/target.mjs';
import { createWedding, weddingRequest } from '../shared/wedding.mjs';

const USAGE = 'Usage: node scripts/create-wedding.mjs --as <email> --couple "Name,Name" --date YYYY-MM-DD [--to YYYY-MM-DD] --city <city> [--functions "Haldi,Pheras"] [--phones "+91…,+91…"] [--passes 10] [--private]';
const { values: v } = parseArgs({ options: {
  as: { type: 'string' }, couple: { type: 'string' }, date: { type: 'string' }, to: { type: 'string' }, city: { type: 'string' },
  functions: { type: 'string', default: '' }, phones: { type: 'string', default: '' }, passes: { type: 'string', default: '10' },
  private: { type: 'boolean', default: false },
} });
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const form = { couple: list(v.couple ?? ''), city: v.city, from: v.date, to: v.to, private: v.private, functions: list(v.functions), couplePhones: list(v.phones) };
const passes = Number(v.passes);
try { weddingRequest(form); } catch (e) { console.error(`Bad --${{ couplePhones: 'phones', from: 'date' }[e.field] ?? e.field ?? '?'}. ${USAGE}`); process.exit(2); }
if (!v.as || !Number.isInteger(passes) || passes < 0) { console.error(USAGE); process.exit(2); }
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
  const { id, cardCode, codes } = await createWedding(call, form, passes);
  console.log(`Wedding id: ${id}`);
  console.log(`Card code (table card, QR and invite): ${cardCode}`);
  console.log(`Personal codes, one use each (${codes.length}):`);
  for (const c of codes) console.log(`  ${c}`);
  process.exit(0);
} catch (e) {
  console.error(`Failed: ${e.message}`);
  process.exit(1);
}
