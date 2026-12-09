import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type Native = { getReferrer(): Promise<string | null> };
const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('InstallReferrer') : null;

/** The Play Store install referrer string, or null off Android / in Expo Go / when there is none. */
export async function getInstallReferrer(): Promise<string | null> {
  if (!native) return null;
  try { return await native.getReferrer(); } catch { return null; }
}
