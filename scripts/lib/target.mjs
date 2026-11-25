/**
 * Which Firebase project a Representative script talks to.
 * GCLOUD_PROJECT=demo-…  → the local emulators (default demo-sceno).
 * Any other project      → the real one, using Application Default Credentials
 *                          (GOOGLE_APPLICATION_CREDENTIALS) and FIREBASE_API_KEY for the client sign-in.
 */
import { createRequire } from 'node:module';
const requireFn = createRequire(new URL('../../functions/package.json', import.meta.url));
export const admin = { app: requireFn('firebase-admin/app'), auth: requireFn('firebase-admin/auth'), fs: requireFn('firebase-admin/firestore') };

export const projectId = process.env.GCLOUD_PROJECT ?? 'demo-sceno';
export const emulated = projectId.startsWith('demo-');
if (emulated) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9098';
}
admin.app.initializeApp({ projectId });
console.error(`Project: ${projectId}${emulated ? ' (emulators)' : ' (REAL)'}`);
