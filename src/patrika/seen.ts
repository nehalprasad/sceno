import AsyncStorage from '@react-native-async-storage/async-storage';

/** The last Patrika version this device played, per Wedding. A new version (republish) plays once more. */
const key = (weddingId: string) => `patrika.seen.${weddingId}`;

export async function seenVersion(weddingId: string): Promise<number | null> {
  const v = await AsyncStorage.getItem(key(weddingId)).catch(() => null);
  return v == null ? null : Number(v);
}

export async function markSeen(weddingId: string, version: number): Promise<void> {
  await AsyncStorage.setItem(key(weddingId), String(version)).catch(() => {});
}
