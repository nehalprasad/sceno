import type { Celebration, Photo, SubEvent } from '../types';

/**
 * In-memory store used only when no Firebase config is set. It holds one demo Wedding (`c1`,
 * the one Pass code SCENO234 joins) with three Functions and some photos, so every screen has
 * something to show. Two Functions are already over and one is still to come.
 */
export const MOCK_NOW = new Date();

/** Like the server: permanent deletes need a WhatsApp re-check in the last 5 minutes. */
export const reverify = { at: 0 };

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number, hour: number) => {
  const d = new Date(MOCK_NOW.getTime() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const celebrations: Celebration[] = [
  {
    id: 'c1',
    title: { en: 'Aarav & Meera' },
    city: { en: 'Jaipur' },
    venue: { en: 'Rambagh Palace' },
    startsAt: at(-2, 10),
    endsAt: at(12, 23),
    coverAccent: '#E8A0B4',
    myRole: 'admin',
    kind: 'wedding',
    published: true,
    joinCode: 'aarav-meera',
  },
];

export const subEvents: SubEvent[] = [
  {
    id: 's1', celebrationId: 'c1', name: 'Haldi', startsAt: at(-2, 10), endsAt: at(-2, 13),
    place: { en: 'Courtyard, Rambagh Palace' }, dress: { en: 'Yellow; old clothes welcome' },
    accent: '#F2C14E', private: false, photoCount: 6, guestCount: 40,
  },
  {
    id: 's2', celebrationId: 'c1', name: 'Sangeet', startsAt: at(-1, 19), endsAt: at(-1, 23),
    place: { en: 'Durbar Hall' }, dress: { en: 'Indo-western' },
    accent: '#C9A9E0', private: false, photoCount: 6, guestCount: 120,
  },
  {
    id: 's3', celebrationId: 'c1', name: 'Wedding', startsAt: at(12, 18),
    place: { en: 'Lawns, Rambagh Palace' }, dress: { en: 'Traditional' },
    accent: '#E8A0B4', private: false, photoCount: 0, guestCount: 0,
  },
];

const people = [{ id: 'u2', name: 'Riya' }, { id: 'u3', name: 'Kabir' }];

export const photos: Photo[] = ['s1', 's2'].flatMap((sid, si) =>
  Array.from({ length: 6 }, (_, i): Photo => {
    const seed = `sceno-${sid}-${i}`;
    return {
      id: `p${si * 6 + i + 1}`,
      subEventId: sid,
      uri: `https://picsum.photos/seed/${seed}/1200/900`,
      thumb: `https://picsum.photos/seed/${seed}/400/300`,
      width: 1200,
      height: 900,
      takenAt: at(si - 2, 11 + i),
      uploadedBy: people[i % people.length],
      tags: i % 3 === 0 ? ['family'] : ['candid'],
      hidden: false,
    };
  }),
);
