import * as Clipboard from 'expo-clipboard';
import type { InviteMedia } from '@/services';

/**
 * Web: the browser's share sheet where there is one (phones, Safari, Edge), with the card or video attached
 * when the browser can share files. Otherwise the message and link are copied so they can be pasted.
 * Returns true when the message was copied (so the caller can say so).
 */
export async function shareInvite(text: string, media?: InviteMedia): Promise<boolean> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (media && nav?.share && nav.canShare) {
    try {
      const blob = await (await fetch(media.url)).blob();
      const file = new File([blob], media.kind === 'video' ? 'invite.mp4' : 'invite.jpg', { type: blob.type || (media.kind === 'video' ? 'video/mp4' : 'image/jpeg') });
      if (nav.canShare({ files: [file] })) {
        await Clipboard.setStringAsync(text); // WhatsApp drops text sent with a file; people paste it as the caption
        await nav.share({ files: [file], text });
        return true;
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return false; // they closed the share sheet
    }
  }
  if (nav?.share) {
    try { await nav.share({ text }); return false; } catch (e) { if ((e as Error)?.name === 'AbortError') return false; }
  }
  await Clipboard.setStringAsync(text);
  return true;
}
