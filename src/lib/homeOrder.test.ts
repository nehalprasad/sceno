// Run with admin's vitest: cd admin && npx vitest run --root .. src/lib/homeOrder.test.ts
// eslint-disable-next-line import/no-unresolved
import { describe, expect, it } from 'vitest';
import { homeOrder } from './homeOrder';

const f = (id: string, startsAt: string, endsAt?: string) => ({ id, startsAt, endsAt });

describe('homeOrder', () => {
  const haldi = f('haldi', '2026-12-10T08:00:00Z', '2026-12-10T11:00:00Z');
  const mehendi = f('mehendi', '2026-12-10T14:00:00Z', '2026-12-10T18:00:00Z');
  const sangeet = f('sangeet', '2026-12-11T14:00:00Z', '2026-12-11T20:00:00Z');

  it('lists functions in time order when none is live', () => {
    expect(homeOrder([sangeet, haldi, mehendi], new Date('2026-12-01T00:00:00Z')).map((s) => s.id)).toEqual(['haldi', 'mehendi', 'sangeet']);
  });
  it('puts the live function first, the rest in time order', () => {
    expect(homeOrder([haldi, mehendi, sangeet], new Date('2026-12-10T15:00:00Z')).map((s) => s.id)).toEqual(['mehendi', 'haldi', 'sangeet']);
  });
});
