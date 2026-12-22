/** The head of every page about one Wedding: its name, status and tabs. */
import type { Wedding } from './data';
import { dateRange, STATUS_LABEL, weddingStatus } from './model';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TABS = [['', 'Overview'], ['photos', 'Photos'], ['waiting', 'Waiting'], ['deleted', 'Deleted'], ['guests', 'Guests']] as const;
export type Tab = (typeof TABS)[number][0];

export function weddingHead(w: Wedding, tab: Tab, waiting: number, staff: boolean): string {
  const st = weddingStatus(w.startsAt, w.endsAt);
  return `<a class="back noprint" href="#/">All Weddings</a>
  <div class="page-head noprint"><div><h1>${esc(w.title)}</h1><p class="meta">${esc(dateRange(w.startsAt, w.endsAt))} · ${esc(w.city)} · ${w.guests} in the Wedding</p></div><div class="head-actions"><span class="status s-${st}">${STATUS_LABEL[st]}</span><a class="btn ghost small" href="#/w/${esc(w.id)}/edit">Edit</a>${staff ? `<a class="btn small" href="#/w/${esc(w.id)}/patrika">Patrika</a>` : ''}</div></div>
  <nav class="tabs noprint" aria-label="Wedding">${TABS.map(([key, label]) => `<a href="#/w/${esc(w.id)}${key ? `/${key}` : ''}"${key === tab ? ' aria-current="page"' : ''}>${label}${key === 'waiting' && waiting ? ` <span class="tag">${waiting}</span>` : ''}</a>`).join('')}</nav>`;
}
