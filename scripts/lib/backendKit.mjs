/** What every backend test file shares: emulator connections, signing in as someone, and the checks. */
import { createRequire } from 'node:module';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
export const requireFn = createRequire(new URL('../../functions/package.json', import.meta.url));
export const admin = { app: requireFn('firebase-admin/app'), auth: requireFn('firebase-admin/auth'), fs: requireFn('firebase-admin/firestore') };

// Ports: your running emulators by default; `npm run test:backend:clean` starts its own on other ports (firebase.test.json).
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9098';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9198';
const port = (host) => Number(host.split(':').pop());
export const PORTS = { firestore: port(process.env.FIRESTORE_EMULATOR_HOST), auth: port(process.env.FIREBASE_AUTH_EMULATOR_HOST),
  storage: port(process.env.FIREBASE_STORAGE_EMULATOR_HOST), functions: Number(process.env.FUNCTIONS_EMULATOR_PORT ?? 5011) };
/** Waits for what a trigger does (counters, previews) instead of sleeping a fixed time and hoping. */
export async function until(what, fn, ms = 20000) {
  for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 300))) {
    const v = await fn(); if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
  }
}
export const projectId = 'demo-sceno';
admin.app.initializeApp({ projectId });
export const adb = admin.fs.getFirestore();

let pass = 0, fail = 0;
export const ok = (name) => { pass++; console.log(`  ✓ ${name}`); };
export const bad = (name, e) => { fail++; console.log(`  ✗ ${name}${e ? `: ${e.message ?? e}` : ''}`); };
export async function expectOk(name, fn) { try { await fn(); ok(name); } catch (e) { bad(name, e); } }
export async function expectDenied(name, fn) {
  try { await fn(); bad(name, new Error('was allowed')); } catch (e) {
    const code = String(e.code ?? e.message);
    /permission|unauthorized/.test(code) ? ok(name) : bad(name, e);
  }
}

let n = 0;
export async function as(uid, claims) {
  const app = initializeApp({ apiKey: 'demo-key', projectId, storageBucket: 'demo-sceno.appspot.com' }, `t${n++}`);
  const auth = getAuth(app); connectAuthEmulator(auth, `http://127.0.0.1:${PORTS.auth}`, { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', PORTS.firestore);
  const fns = getFunctions(app, 'asia-south1'); connectFunctionsEmulator(fns, '127.0.0.1', PORTS.functions);
  const st = getStorage(app); connectStorageEmulator(st, '127.0.0.1', PORTS.storage);
  if (uid) await signInWithCustomToken(auth, await admin.auth.getAuth().createCustomToken(uid, claims));
  return { app, db, fns, st, call: (name, data) => httpsCallable(fns, name)(data) };
}

/** Prints the totals and ends the process, failing if any check did. */
export function finish() {
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
