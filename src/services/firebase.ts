/**
 * Firebase client. Turns on when EXPO_PUBLIC_FIREBASE_* values are set (see .env.example).
 * EXPO_PUBLIC_USE_EMULATOR=1 points everything at the local Emulator Suite instead of the cloud.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { Auth, connectAuthEmulator, getAuth, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, Firestore, initializeFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, Functions, getFunctions } from 'firebase/functions';
import { connectStorageEmulator, FirebaseStorage, getStorage } from 'firebase/storage';

const env = process.env;
const config = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseEnabled = !!(config.apiKey && config.projectId);
const useEmulator = env.EXPO_PUBLIC_USE_EMULATOR === '1';
/**
 * Where the emulators run. EXPO_PUBLIC_EMULATOR_HOST wins; otherwise the Mac the app's code came from, so a
 * phone that scanned the dev-server QR on the same Wi-Fi reaches them too (127.0.0.1 would be the phone itself).
 */
function devHost(): string {
  if (env.EXPO_PUBLIC_EMULATOR_HOST) return env.EXPO_PUBLIC_EMULATOR_HOST;
  if (Platform.OS === 'web') return typeof location !== 'undefined' && location.hostname ? location.hostname : '127.0.0.1';
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.36:8082"
  return hostUri ? hostUri.replace(/:\d+$/, '') : '127.0.0.1';
}
const emuHost = useEmulator ? devHost() : '127.0.0.1';

/**
 * Download URLs are stored whole, with the host of the device that made them. In emulator mode, swap a local
 * host for emuHost so photos uploaded from the simulator also load on a phone. Cloud URLs pass through.
 */
export function emuUrl<T extends string | undefined | null>(u: T): T {
  if (!useEmulator || !u) return u;
  return u.replace(/^http:\/\/(127\.0\.0\.1|localhost)(?=:\d+\/)/, `http://${emuHost}`) as T;
}
export const REGION = 'asia-south1';

let cache: { app: FirebaseApp; auth: Auth; db: Firestore; storage: FirebaseStorage; fns: Functions } | null = null;

export function fb() {
  if (cache) return cache;
  const fresh = !getApps().length;
  const app = fresh ? initializeApp(config) : getApp();
  let auth: Auth;
  try {
    // React Native build exports getReactNativePersistence; keeps people signed in across restarts.
    const rnPersistence = (FirebaseAuth as unknown as { getReactNativePersistence: (s: typeof AsyncStorage) => FirebaseAuth.Persistence }).getReactNativePersistence;
    auth = initializeAuth(app, { persistence: rnPersistence(AsyncStorage) });
  } catch {
    auth = getAuth(app);
  }
  const db = initializeFirestore(app, { experimentalForceLongPolling: true, ignoreUndefinedProperties: true });
  const storage = getStorage(app);
  const fns = getFunctions(app, REGION);
  if (useEmulator && fresh) {
    connectAuthEmulator(auth, `http://${emuHost}:9098`, { disableWarnings: true });
    connectFirestoreEmulator(db, emuHost, 8085);
    connectStorageEmulator(storage, emuHost, 9198);
    connectFunctionsEmulator(fns, emuHost, 5011);
  }
  cache = { app, auth, db, storage, fns };
  return cache;
}
