import { patrika } from '@/services';
import type { PatrikaData } from './data';
import { markSeen, seenVersion } from './seen';

export interface PublishedPatrika {
  version: number;
  templateId: string;
  data: PatrikaData;
  song: { url: string; startSec: number } | null;
}

// One load per Wedding is shared by the join/Home check and the play screen that follows it.
const cache = new Map<string, Promise<PublishedPatrika | null>>();

export function loadPublished(weddingId: string, fresh = false): Promise<PublishedPatrika | null> {
  if (fresh || !cache.has(weddingId)) {
    const p = patrika.published(weddingId).catch(() => null);
    cache.set(weddingId, p);
  }
  return cache.get(weddingId)!;
}

/** True when a Patrika is published and this device hasn't played this version yet. */
export async function hasUnseenPatrika(weddingId: string, fresh = false): Promise<boolean> {
  const [p, seen] = await Promise.all([loadPublished(weddingId, fresh), seenVersion(weddingId)]);
  return !!p && p.version !== seen;
}

export { markSeen };
