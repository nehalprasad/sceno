import { describe, expect, test } from 'vitest';
import { clock, cropFor, emptyDraft, fileProblem, mediaPath, missing, panCrop, previewLink, publishDoc, startPoint, unpublishedChanges, withTemplate, zoomCrop, zoomOf, type PatrikaDoc } from './patrika';

const wide = { width: 4000, height: 2000 }; // 2:1
const tall = { width: 1000, height: 3000 }; // 1:3

describe('cropFor', () => {
  test('a wide photo in a 4:5 slot keeps the full height, centred', () => {
    const c = cropFor(wide, 4 / 5);
    expect(c.h).toBe(1);
    expect(c.w).toBeCloseTo(0.4); // 1600 px of 4000
    expect(c.x).toBeCloseTo(0.3);
    expect((c.w * wide.width) / (c.h * wide.height)).toBeCloseTo(4 / 5);
  });
  test('a tall photo in a square slot keeps the full width', () => {
    const c = cropFor(tall, 1);
    expect(c).toMatchObject({ x: 0, w: 1 });
    expect(c.h).toBeCloseTo(1 / 3);
  });
  test('zoom shrinks the box and the centre is kept inside the image', () => {
    const c = cropFor(wide, 1, 2, 0.99, 0.01);
    expect(c.w).toBeCloseTo(0.25);
    expect(c.h).toBeCloseTo(0.5);
    expect(c.x + c.w).toBeCloseTo(1);
    expect(c.y).toBe(0);
    expect(zoomOf(wide, 1, c)).toBeCloseTo(2);
  });
  test('zoom is held between 1 and 4', () => {
    expect(cropFor(wide, 1, 0.2).h).toBe(1);
    expect(zoomOf(wide, 1, cropFor(wide, 1, 9))).toBeCloseTo(4);
  });
});

test('panning stops at the image edges; zooming keeps the centre', () => {
  const c = cropFor(wide, 1, 2);
  expect(panCrop(c, 5, -5)).toMatchObject({ x: 1 - c.w, y: 0 });
  const z = zoomCrop(wide, 1, panCrop(c, 0.1, 0), 1.5);
  expect(z.x + z.w / 2).toBeCloseTo(c.x + c.w / 2 + 0.1);
});

test('the song start point is to a tenth of a second and inside the song', () => {
  expect(startPoint(42.37, 200)).toBe(42.4);
  expect(startPoint(250, 200)).toBe(200);
  expect(startPoint(-3, NaN)).toBe(0);
  expect(clock(65.9)).toBe('1:05');
});

test('only songs and photos up to 25 MB are taken', () => {
  expect(fileProblem({ type: 'audio/mpeg', size: 5e6 }, 'song')).toBeNull();
  expect(fileProblem({ type: 'image/jpeg', size: 5e6 }, 'song')).toMatch(/song file/);
  expect(fileProblem({ type: 'image/png', size: 30e6 }, 'photo')).toMatch(/25 MB/);
});

test('media paths sit under the Wedding with a fresh name', () => {
  expect(mediaPath('w1', 'song', { name: 'Kesariya.MP3', type: 'audio/mpeg' }, 7)).toBe('patrika/w1/song-7.mp3');
  expect(mediaPath('w1', 'hero', { name: 'blob', type: 'image/webp' }, 7)).toBe('patrika/w1/hero-7.webp');
});

const full = (): PatrikaDoc => ({
  ...emptyDraft('floral'),
  song: { path: 'patrika/w1/song-1.mp3', startSec: 42 },
  photos: Object.fromEntries(['hero', 'partner1', 'partner2', 'closing'].map((id) => [id, { path: `patrika/w1/${id}.jpg`, crop: { x: 0, y: 0, w: 1, h: 1 } }])),
});

test('missing names the song and each empty slot by its label', () => {
  expect(missing(emptyDraft('floral'))).toEqual(['The song', 'Photo: The couple together', 'Photo: First name in the title', 'Photo: Second name in the title', 'Photo: Closing photo']);
  expect(missing(full())).toEqual([]);
});

test('publishing sets status and publishedAt and bumps the version', () => {
  const now = new Date('2026-12-09T10:00:00Z');
  const first = publishDoc(full(), null, now);
  expect(first).toMatchObject({ status: 'published', version: 1, publishedAt: '2026-12-09T10:00:00.000Z' });
  expect(publishDoc({ ...full(), version: 1 }, first, now).version).toBe(2);
  expect(() => publishDoc(emptyDraft(), null)).toThrow('not_ready');
});

test('unpublished changes compare what Guests see, not status or version', () => {
  const pub = publishDoc(full(), null);
  expect(unpublishedChanges(full(), null)).toBe(true);
  expect(unpublishedChanges({ ...full(), version: 1 }, pub)).toBe(false);
  expect(unpublishedChanges({ ...full(), song: { path: 'x', startSec: 1 } }, pub)).toBe(true);
});

test('switching to the same Template keeps the photos; an unknown one falls back to Floral', () => {
  expect(withTemplate(full(), 'floral').photos.hero).toBeTruthy();
  expect(withTemplate(full(), 'nope').templateId).toBe('floral');
});

test('changing Template keeps every photo, re-cropped to the new slot around the same spot and zoom', () => {
  for (const img of [wide, tall]) {
    const crop = cropFor(img, 4 / 5, 2, 0.4, 0.5);
    const d: PatrikaDoc = { ...full(), photos: { ...full().photos, hero: { path: 'p/hero.jpg', crop } } };
    const royal = withTemplate(d, 'royal');
    expect(Object.keys(royal.photos).sort()).toEqual(Object.keys(d.photos).sort());
    const c = royal.photos.hero.crop;
    expect(royal.photos.hero.path).toBe('p/hero.jpg');
    expect((c.w * img.width) / (c.h * img.height)).toBeCloseTo(3 / 5, 2); // Royal's hero shape, so nothing is stretched
    expect(zoomOf(img, 3 / 5, c)).toBeCloseTo(2, 1);
    expect(c.x + c.w / 2).toBeCloseTo(crop.x + crop.w / 2, 2);
    const back = withTemplate(royal, 'floral').photos.hero.crop;
    for (const k of ['x', 'y', 'w', 'h'] as const) expect(back[k]).toBeCloseTo(crop[k], 2);
  }
});

test('the preview link opens the app', () => {
  expect(previewLink('abc_DEF-123')).toBe('sceno://patrika/preview/abc_DEF-123');
});
