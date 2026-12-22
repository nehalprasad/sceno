import { describe, expect, it } from 'vitest';
import { adminRows, chunks, dateRange, dayTime, daysLeft, guestRows, isRepresentative, webUrl, weddingStatus, editForm } from './model';

const d = (s: string) => new Date(s);

describe('weddingStatus', () => {
  const s = d('2026-12-02T18:30:00Z'), e = d('2026-12-05T18:29:00Z');
  it('is upcoming before, live during, done after', () => {
    expect(weddingStatus(s, e, d('2026-12-01T00:00:00Z'))).toBe('upcoming');
    expect(weddingStatus(s, e, d('2026-12-04T00:00:00Z'))).toBe('live');
    expect(weddingStatus(s, e, d('2026-12-06T00:00:00Z'))).toBe('done');
  });
});

describe('dateRange (India time)', () => {
  it('collapses a shared month and a single day', () => {
    expect(dateRange(d('2026-12-02T18:30:00Z'), d('2026-12-05T18:29:00Z'))).toBe('3–5 Dec 2026');
    expect(dateRange(d('2026-12-02T18:30:00Z'), d('2026-12-03T18:29:00Z'))).toBe('3 Dec 2026');
    expect(dateRange(d('2026-12-30T18:30:00Z'), d('2027-01-02T18:29:00Z'))).toBe('31 Dec 2026 – 2 Jan 2027');
  });
});

describe('adminRows', () => {
  it('lists admins other than the Representative; joined once they have a Sceno name', () => {
    const rows = adminRows([
      { uid: 'rep', role: 'admin', name: 'Asha', phone: '' },
      { uid: 'a', role: 'admin', name: '', phone: '+919811111111' },
      { uid: 'b', role: 'admin', name: 'Dev', phone: '+919822222222' },
      { uid: 'g', role: 'guest', name: 'Priya', phone: '' },
    ], 'rep');
    expect(rows).toEqual([
      { phone: '+919811111111', name: '', joined: false },
      { phone: '+919822222222', name: 'Dev', joined: true },
    ]);
  });
});

describe('isRepresentative', () => {
  it('needs the claim to be exactly true', () => {
    expect(isRepresentative({ representative: true })).toBe(true);
    expect(isRepresentative({ representative: 'true' })).toBe(false);
    expect(isRepresentative({})).toBe(false);
    expect(isRepresentative({ staff: true })).toBe(true); // Staff set up Weddings too
  });
});

describe('dayTime', () => {
  it('shows India time with am/pm', () => {
    expect(dayTime(d('2027-01-18T05:00:00Z'))).toBe('Mon 18 Jan, 10:30 am');
  });
});

describe('editForm', () => {
  const page = {
    wedding: { title: 'Isha & Om', city: 'Pune', startsAt: new Date('2026-12-02T18:30:00Z'), endsAt: new Date('2026-12-04T18:29:00Z'), representativeId: 'rep' },
    functions: [{ name: 'Haldi', startsAt: new Date('2026-12-03T05:00:00Z'), timeTbd: false, place: 'Lawn', mapLink: 'https://maps.app.goo.gl/x' }, { name: 'Pheras', startsAt: new Date('2026-12-02T18:30:00Z'), timeTbd: true, place: 'Pune' }],
    members: [{ uid: 'rep', role: 'admin', phone: '+911' }, { uid: 'a', role: 'admin', phone: '+919811111111' }, { uid: 'g', role: 'guest', phone: '+912' }],
  };
  it('fills the New Wedding form in India time; untimed functions have no time; the Representative is not listed as an admin', () => {
    expect(editForm(page)).toEqual({
      couple: ['Isha', 'Om'], city: 'Pune', from: '2026-12-03', to: '2026-12-04',
      functions: [{ name: 'Haldi', at: '2026-12-03T10:30', venue: 'Lawn', mapLink: 'https://maps.app.goo.gl/x' }, { name: 'Pheras', at: '', venue: 'Pune', mapLink: '' }],
      admins: ['+919811111111'],
    });
  });
});

describe('photos and Guests', () => {
  it('counts the days a deleted photo can still be restored, never below 1', () => {
    const at = d('2026-12-01T10:00:00Z');
    expect(daysLeft(at, at)).toBe(30);
    expect(daysLeft(at, d('2026-12-29T11:00:00Z'))).toBe(2);
    expect(daysLeft(at, d('2027-01-05T10:00:00Z'))).toBe(1);
  });
  it('lists Guests without admins, latest first, by Bio name when there is one', () => {
    const rows = guestRows([
      { uid: 'a', role: 'admin', name: 'Admin' },
      { uid: 'g', role: 'guest', name: 'old', bio: { name: 'Priya' }, uploads: 3, joinedAt: d('2026-12-01T00:00:00Z') },
      { uid: 'n', role: 'guest', name: '', bio: null, joinedAt: d('2026-12-02T00:00:00Z') },
    ]);
    expect(rows.map((r) => [r.uid, r.name, r.uploads])).toEqual([['n', '', 0], ['g', 'Priya', 3]]);
  });
  it('only lets web addresses become links', () => {
    expect(webUrl('https://x.test/a.jpg')).toBe('https://x.test/a.jpg');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '', null, undefined]) expect(webUrl(bad)).toBe('');
  });
  it('splits long lists', () => { expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]); expect(chunks([], 2)).toEqual([]); });
});
