import { httpsCallable } from 'firebase/functions';
import { fb } from '@/services/firebase';
import { firebaseEnabled } from '@/services';

/** After an upload batch: server writes the "your N uploads are done" notice and push. Best-effort. */
export async function reportUploadsDone(celebrationId: string, count: number) {
  if (!firebaseEnabled || !count) return;
  await httpsCallable(fb().fns, 'uploadsDone')({ celebrationId, count }).catch(() => {});
}
