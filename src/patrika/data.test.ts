// Run with admin's vitest: cd admin && npx vitest run --root .. src/patrika/data.test.ts
// eslint-disable-next-line import/no-unresolved
import { describe, expect, it } from 'vitest';
import { buildPatrikaData } from './data';

const wedding = { title: { en: 'Aarav & Meera' }, startsAt: '2026-12-12T10:00:00+05:30' };
const fn = (id: string, startsAt: string, priv = false) => ({ id, name: id, startsAt, place: { en: `${id} lawn` }, private: priv, mapLink: `${id} map` });

describe('buildPatrikaData', () => {
  it('splits the couple names as typed', () => {
    const d = buildPatrikaData({ wedding, functions: [], photoUrls: {}, slots: [] });
    expect(d.names).toEqual(['Aarav', 'Meera']);
  });
  it('lists the Functions in time order and leaves out Family-only ones', () => {
    const d = buildPatrikaData({ wedding, functions: [fn('sangeet', '2026-12-11T19:00:00+05:30'), fn('haldi', '2026-12-10T09:00:00+05:30'), fn('secret', '2026-12-09T09:00:00+05:30', true)], photoUrls: {}, slots: [] });
    expect(d.functions.map((f) => f.id)).toEqual(['haldi', 'sangeet']);
  });
  it('gives each slot its photo URL and crop, or null when Staff left it empty', () => {
    const slots = [{ id: 'hero', aspect: 3 / 4, label: 'Couple' }, { id: 'bride', aspect: 1, label: 'Bride' }];
    const crop = { x: 0, y: 0.1, w: 1, h: 0.8 };
    const d = buildPatrikaData({ wedding, functions: [], slots, photoUrls: { hero: { url: 'https://x/hero.jpg', crop } } });
    expect(d.photos).toEqual({ hero: { url: 'https://x/hero.jpg', crop }, bride: null });
  });
  it('counts down to the first Function, or the Wedding start when there are none', () => {
    const withFns = buildPatrikaData({ wedding, functions: [fn('haldi', '2026-12-10T09:00:00+05:30')], photoUrls: {}, slots: [] });
    expect(withFns.countdownTo).toBe('2026-12-10T09:00:00+05:30');
    expect(buildPatrikaData({ wedding, functions: [], photoUrls: {}, slots: [] }).countdownTo).toBe(wedding.startsAt);
  });
});
