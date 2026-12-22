/** Web: browsers get no phone push. Same exports as push.ts, doing nothing. */
export async function registerForPush(_uid: string): Promise<string | null> {
  return null;
}

export function usePush(_uid: string | null | undefined) {}
