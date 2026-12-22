/**
 * The Staff Patrika form's model (ticket 03), kept apart from Firebase and the DOM so it can be tested.
 * The Patrika doc shape matches src/services/types.ts `Patrika`; Templates come from the app's catalog.
 */
import { DEFAULT_TEMPLATE_ID, TEMPLATES, templateMeta, type PhotoSlot, type TemplateMeta } from '../../src/patrika/catalog';

export { TEMPLATES, templateMeta, type PhotoSlot, type TemplateMeta };

/** Fractions of the image, 0..1. */
export interface Crop { x: number; y: number; w: number; h: number }
export interface PatrikaPhoto { path: string; crop: Crop }
export interface PatrikaDoc {
  templateId: string;
  song: { path: string; startSec: number } | null;
  photos: Record<string, PatrikaPhoto>;
  status: 'draft' | 'published';
  publishedAt: string | null;
  version: number;
}

/** Biggest file Storage accepts for Patrika media (storage.rules). */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
/** Most a photo can be zoomed into its slot. */
export const MAX_ZOOM = 4;

export const emptyDraft = (templateId = DEFAULT_TEMPLATE_ID): PatrikaDoc =>
  ({ templateId, song: null, photos: {}, status: 'draft', publishedAt: null, version: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10000) / 10000;

/**
 * The crop of an image (natural size in px) for a slot of `aspect` (width / height): the largest box of that
 * aspect, shrunk by `zoom`, centred on (cx, cy) as fractions of the image and kept inside it.
 */
export function cropFor(img: { width: number; height: number }, aspect: number, zoom = 1, cx = 0.5, cy = 0.5): Crop {
  const z = clamp(zoom, 1, MAX_ZOOM);
  const fitsWide = img.width / img.height > aspect;
  const bw = (fitsWide ? img.height * aspect : img.width) / z;
  const bh = (fitsWide ? img.height : img.width / aspect) / z;
  const w = bw / img.width, h = bh / img.height;
  return { x: round(clamp(cx - w / 2, 0, 1 - w)), y: round(clamp(cy - h / 2, 0, 1 - h)), w: round(w), h: round(h) };
}

/** How far a crop is zoomed in, from its width (1 = the whole fitting box). */
export function zoomOf(img: { width: number; height: number }, aspect: number, crop: Crop): number {
  return round(cropFor(img, aspect).w / crop.w);
}

/** Moves a crop by (dx, dy), fractions of the image, without leaving the image. */
export function panCrop(crop: Crop, dx: number, dy: number): Crop {
  return { ...crop, x: round(clamp(crop.x + dx, 0, 1 - crop.w)), y: round(clamp(crop.y + dy, 0, 1 - crop.h)) };
}

/** Re-zooms a crop around its own centre. */
export function zoomCrop(img: { width: number; height: number }, aspect: number, crop: Crop, zoom: number): Crop {
  return cropFor(img, aspect, zoom, crop.x + crop.w / 2, crop.y + crop.h / 2);
}

/** The song's start point from where the player is, to a tenth of a second, inside the song. */
export function startPoint(currentTime: number, duration: number): number {
  const end = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
  return Math.round(clamp(currentTime || 0, 0, end) * 10) / 10;
}

/** "1:05" */
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** Why a chosen file can't be used, or null. */
export function fileProblem(file: { type: string; size: number }, kind: 'song' | 'photo'): string | null {
  const want = kind === 'song' ? 'audio/' : 'image/';
  if (!file.type.startsWith(want)) return kind === 'song' ? 'Choose a song file, such as MP3 or M4A.' : 'Choose a photo, such as JPG or PNG.';
  if (file.size > MAX_MEDIA_BYTES) return 'That file is over 25 MB. Choose a smaller one.';
  return null;
}

/** Where a song or slot photo goes in Storage. A new name each time, so a replaced file never shows from a cache. */
export function mediaPath(weddingId: string, name: string, file: { name: string; type: string }, stamp = Date.now()): string {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(file.name)?.[1] ?? file.type.split('/')[1] ?? 'bin').toLowerCase();
  return `patrika/${weddingId}/${name}-${stamp}.${ext}`;
}

/**
 * Switching Template keeps each photo whose slot the new one has too, re-cropped to that slot's shape around the
 * same centre and at the same zoom. The image's own shape comes from its old crop, so nothing needs loading.
 */
export function withTemplate(draft: PatrikaDoc, templateId: string): PatrikaDoc {
  const from = templateMeta(draft.templateId), to = templateMeta(templateId);
  const photos: PatrikaDoc['photos'] = {};
  for (const [id, photo] of Object.entries(draft.photos)) {
    const a = from.slots.find((s) => s.id === id), b = to.slots.find((s) => s.id === id);
    if (!a || !b) continue;
    const { crop } = photo;
    const img = { width: (a.aspect * crop.h) / crop.w, height: 1 };
    photos[id] = a.aspect === b.aspect ? photo
      : { ...photo, crop: cropFor(img, b.aspect, zoomOf(img, a.aspect, crop), crop.x + crop.w / 2, crop.y + crop.h / 2) };
  }
  return { ...draft, templateId: to.id, photos };
}

/** What still needs doing before the Patrika can be published, in words. Empty when it's ready. */
export function missing(draft: PatrikaDoc): string[] {
  const meta = templateMeta(draft.templateId);
  const out = draft.song ? [] : ['The song'];
  for (const s of meta.slots) if (!draft.photos[s.id]) out.push(`Photo: ${s.label}`);
  return out;
}

/** The published doc: the draft as it is now, one version on from what Guests last saw. */
export function publishDoc(draft: PatrikaDoc, published: PatrikaDoc | null, now = new Date()): PatrikaDoc {
  if (missing(draft).length) throw new Error('not_ready');
  return { ...draft, status: 'published', publishedAt: now.toISOString(), version: Math.max(published?.version ?? 0, draft.version) + 1 };
}

/** True when the draft holds changes Guests haven't seen. */
export function unpublishedChanges(draft: PatrikaDoc, published: PatrikaDoc | null): boolean {
  if (!published) return true;
  const strip = (d: PatrikaDoc) => JSON.stringify([d.templateId, d.song, Object.entries(d.photos).sort(([a], [b]) => a.localeCompare(b))]);
  return strip(draft) !== strip(published);
}

/** The deep link a preview QR opens in the app. */
export const previewLink = (token: string) => `sceno://patrika/preview/${encodeURIComponent(token)}`;
