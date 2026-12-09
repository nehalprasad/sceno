import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { connectStorageEmulator, getStorage } from 'firebase/storage';

const env = import.meta.env;
/** `npm run dev` with no VITE_FIREBASE_API_KEY talks to the local emulators (ports from firebase.json). */
export const emulated = !env.VITE_FIREBASE_API_KEY;
if (emulated && env.PROD) throw new Error('Set VITE_FIREBASE_* in admin/.env.production before building (see admin/README.md).');

const app = initializeApp(emulated
  ? { apiKey: 'demo-key', projectId: 'demo-sceno', authDomain: 'demo-sceno.firebaseapp.com', storageBucket: 'demo-sceno.appspot.com' }
  : { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, appId: env.VITE_FIREBASE_APP_ID });

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
const fns = getFunctions(app, 'asia-south1');
if (emulated) {
  const host = location.hostname;
  connectAuthEmulator(auth, `http://${host}:9098`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8085);
  connectFunctionsEmulator(fns, host, 5011);
  connectStorageEmulator(storage, host, 9198);
}

export const call = <T = any>(name: string, data: unknown): Promise<T> => httpsCallable(fns, name)(data).then((r) => r.data as T);
