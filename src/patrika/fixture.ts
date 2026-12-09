import { templateMeta } from './catalog';
import { buildPatrikaData } from './data';

/** Synthetic Wedding for the dev route. Photos are placeholder stock, the song a public test track; replace both with real material before review. */
const soon = (days: number, h: number, m = 0) => {
  const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString();
};
const pic = (id: string, w: number, h: number) => ({ url: `https://picsum.photos/id/${id}/${w}/${h}`, crop: { x: 0, y: 0, w: 1, h: 1 } });

export const fixtureData = buildPatrikaData({
  wedding: { title: { en: 'Aarav & Meera' }, startsAt: soon(12, 9) },
  slots: templateMeta('floral').slots,
  functions: [
    { id: 'sangeet', name: 'Sangeet', startsAt: soon(13, 19), endsAt: soon(13, 23), place: { en: 'The Leela Palace, Udaipur' }, private: false, mapsQuery: 'The Leela Palace Udaipur' },
    { id: 'haldi', name: 'Haldi', startsAt: soon(12, 9), endsAt: soon(12, 12), place: { en: 'Courtyard, Jagmandir Island' }, private: false, mapsQuery: 'Jagmandir Island Palace Udaipur' },
    { id: 'pheras', name: 'Pheras', startsAt: soon(14, 18, 30), place: { en: 'Lakeside Lawns, The Oberoi Udaivilas' }, private: false, mapsQuery: 'The Oberoi Udaivilas' },
    { id: 'family', name: 'Family lunch', startsAt: soon(11, 13), place: { en: 'Home' }, private: true },
  ],
  photoUrls: { hero: pic('1027', 1200, 1500), partner1: pic('1011', 900, 1200), partner2: pic('64', 900, 1200), closing: pic('342', 1000, 1000) },
});

export const fixtureSong = { url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', startSec: 42 };
