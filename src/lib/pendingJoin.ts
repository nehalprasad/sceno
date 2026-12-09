import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { getInstallReferrer } from '../../modules/install-referrer';
import { parseGatePass, parseReferrer, type GatePass } from './gatePass';

/** Set once the first-launch check has run, so the clipboard is only read on the very first launch. */
const CHECKED = 'join.firstLaunchChecked';

/**
 * On first launch, finds the invitation link a Guest tapped before installing:
 * the Android install referrer first, then the link the page copied to the clipboard.
 * Runs once per install; later launches return {}.
 */
export async function findPendingJoin(): Promise<GatePass> {
  try {
    if (await AsyncStorage.getItem(CHECKED)) return {};
    await AsyncStorage.setItem(CHECKED, '1');
  } catch { return {}; }
  const fromReferrer = parseReferrer(await getInstallReferrer());
  if (fromReferrer.joinCode) return fromReferrer;
  try {
    // hasStringAsync doesn't trigger iOS's paste prompt; only read when there is text.
    if (!(await Clipboard.hasStringAsync())) return {};
    const gp = parseGatePass(await Clipboard.getStringAsync());
    return gp.joinCode ? gp : {};
  } catch { return {}; }
}
