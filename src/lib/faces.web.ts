import type { Photo } from '@/services';
import type { MatchResult } from '@/lib/faces';

/**
 * Web: "Photos of me" keeps the selfie in this tab only. A picked photo is a blob: URL that dies on reload,
 * and nothing about it is uploaded. Face matching needs the phone app, so it reports "not available".
 */
let selfie: string | null = null;

export async function getSelfie(): Promise<string | null> { return selfie; }
export async function setSelfie(uri: string): Promise<string> { selfie = uri; return uri; }
export async function clearSelfie() { selfie = null; }

export type { MatchResult } from '@/lib/faces';

export async function matchFaces(_selfieUri: string, _photos: Photo[], _onProgress?: (done: number, total: number) => void): Promise<MatchResult> {
  return { available: false };
}
