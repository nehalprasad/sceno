import { partStatus } from './dates';

type Timed = { startsAt: string; endsAt?: string; timeTbd?: boolean };

/** Home's order: the live Function first, then every Function by start time. */
export function homeOrder<T extends Timed>(subs: T[], n: Date): T[] {
  const sorted = [...subs].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const live = sorted.find((s) => partStatus(s.startsAt, s.endsAt, n, s.timeTbd) === 'live');
  return live ? [live, ...sorted.filter((s) => s !== live)] : sorted;
}
