import type { Localized } from '@/i18n';

export interface User {
  id: string;
  name: string;
  phone: string; // E.164
  avatar?: string; // local or Storage URL
}

/** The whole Wedding. */
export interface Celebration {
  id: string;
  title: Localized; // "Aarav & Meera"
  city: Localized;
  venue: Localized;
  startsAt: string; // ISO
  endsAt: string;
  coverAccent: string;
  kind?: string; // always 'wedding'; older docs may hold other kinds
  published: boolean; // the finished album was announced to everyone
  subEventCount?: number; // from the public invite preview
  guestCount?: number; // members joined (kept by functions)
  joinCode?: string; // name-based code for links, e.g. "ishan-pinki"
}

/** A sub-event: Haldi, Mehendi, Sangeet… Names are kept as entered by the host. */
export interface SubEvent {
  id: string;
  celebrationId: string;
  name: string;
  startsAt: string;
  endsAt?: string;
  place: Localized;
  dress?: Localized;
  note?: Localized;
  accent: string;
  private: boolean; // only members with the family role see it
  mapsQuery?: string;
  mapLink?: string; // pasted Google/Apple Maps link or search text; Directions opens it
  cover?: InviteMedia; // cover photo or ≤30 s teaser video, shown whole on the accent colour
  photoCount: number;
  guestCount: number;
  /** Created from a preset with only the day known; the host still has to set the time. */
  timeTbd?: boolean;
}

export type PhotoTag = 'rituals' | 'candid' | 'family';

export interface Photo {
  id: string;
  subEventId: string;
  uri: string;
  width: number;
  height: number;
  takenAt: string; // EXIF capture time, used for auto-sorting
  uploadedBy: { id: string; name: string };
  tags: PhotoTag[];
  hidden: boolean;
  noDownload?: boolean; // set by the server when the uploader turned off "Others can download my photos"
  thumb?: string; // ~400px server thumbnail for grids; falls back to uri
  medium?: string; // ~1200px for the viewer; falls back to uri
}

export interface OtpChannelResult {
  requestId: string;
  channel: 'whatsapp' | 'sms';
  resendAfterSec: number;
}

/** Free WhatsApp login: the guest sends `code` to Sceno's number; the app polls until it lands. */
export interface WaLoginStart {
  loginId: string;
  secret: string;
  code: string;
  waNumber: string;
  expiresInSec: number;
  dev: boolean;
}

export interface InviteMedia { url: string; kind: 'image' | 'video' }
export interface Notice { id: string; kind: 'photos' | 'you' | 'reminder' | 'change' | 'album' | 'mine'; text: { en: string; hi: string }; at: string; read: boolean; link?: string }
export interface Prefs { waUpdates: boolean; push: boolean; findMe: boolean; fullQuality: boolean; wifiOnly: boolean; othersDownload: boolean; muteDuringEvents: boolean; lang?: string /* UI language; invites and notices use it */ }
export interface PickedAsset { uri: string; width: number; height: number; takenAt?: string }
/** id: a fixed photo id so retries are idempotent. onProgress: 0..1 of the file upload. */
export interface UploadOpts { id?: string; onProgress?: (fraction: number) => void }
/** A Wedding's Patrika: celebrations/{id}/patrika/{draft|published}. Written by Staff only.
 * Couple names, Functions, dates and venues come from the Wedding, never copied here. */
export interface PatrikaCrop { x: number; y: number; w: number; h: number } // fractions of the image, 0..1
export interface PatrikaPhoto { path: string; crop: PatrikaCrop } // Storage path under patrika/{weddingId}/
export interface Patrika {
  templateId: string;
  song: { path: string; startSec: number } | null;
  photos: Record<string, PatrikaPhoto>; // Template slot id -> photo
  status: 'draft' | 'published';
  publishedAt: string | null;
  version: number;
}
