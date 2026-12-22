/** The Photos, Waiting and Deleted tabs of a Wedding (ticket v2/10). */
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { weddingPage, type WeddingFunction } from './data';
import { dayTime, daysLeft, KEEP_DELETED_DAYS } from './model';
import { deleteForever, functionPhotos, removedPhotos, setHoldUploads, setPhotoState, waitingCount, waitingPhotos, type Photo, type PhotoState } from './moderation';
import { esc, weddingHead } from './weddingTabs';

export type PhotoTab = 'photos' | 'waiting' | 'deleted';
interface Action { label: string; doing: string; ghost?: boolean; run: (ids: string[]) => Promise<unknown> }
const many = (n: number) => `${n} photo${n === 1 ? '' : 's'}`;

/** `functionId` keeps the chosen Function when the Photos tab redraws. */
export async function photosView(app: HTMLElement, id: string, tab: PhotoTab, staff: boolean, errorText: (e: unknown) => string, functionId?: string): Promise<void> {
  const here = location.hash;
  const [page, waiting] = await Promise.all([weddingPage(id), waitingCount(id)]);
  if (!page) { app.innerHTML = '<a class="back" href="#/">All Weddings</a><h1>Wedding not found</h1>'; return; }
  const { wedding: w, functions } = page;
  const nameOf = (fid: string) => functions.find((f) => f.id === fid)?.name ?? 'Removed function';
  const chosen = tab === 'photos' ? functions.find((f) => f.id === functionId) ?? functions.find((f) => f.photos > 0) ?? functions[0] : undefined;

  let photos: Photo[] = [];
  let next: QueryDocumentSnapshot | undefined;
  if (tab === 'waiting') photos = await waitingPhotos(id);
  else if (tab === 'deleted') photos = await removedPhotos(id);
  else if (chosen) ({ photos, next } = await functionPhotos(id, chosen.id));
  if (location.hash !== here) return; // they moved on while this loaded

  const redraw = () => photosView(app, id, tab, staff, errorText, chosen?.id);
  const set = (state: PhotoState) => (ids: string[]) => setPhotoState(id, ids, state);
  const actions: Action[] = tab === 'photos'
    ? [{ label: 'Hide', doing: 'Hiding…', ghost: true, run: set('hidden') }, { label: 'Delete', doing: 'Deleting…', run: set('deleted') }]
    : tab === 'waiting'
      ? [{ label: 'Reject', doing: 'Rejecting…', ghost: true, run: set('deleted') }, { label: 'Approve', doing: 'Approving…', run: set('visible') }]
      : [{ label: 'Delete forever', doing: 'Deleting…', ghost: true, run: (ids) => askPassword(app, ids, (pw) => deleteForever(id, ids, pw), errorText) }, { label: 'Restore', doing: 'Restoring…', run: set('visible') }];

  const tile = (p: Photo) => {
    const what = `photo by ${p.by}, ${nameOf(p.functionId)}`;
    const left = p.state === 'deleted' && p.stateAt ? daysLeft(p.stateAt) : null;
    const state = p.state === 'hidden' ? 'Hidden' : left !== null ? `${left} day${left === 1 ? '' : 's'} left` : '';
    return `<li class="ph"><button type="button" class="ph-pick" data-photo="${esc(p.id)}" aria-pressed="false" aria-label="Select ${esc(what)}">
        ${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" decoding="async">` : '<span class="ph-none">No picture</span>'}
        ${state ? `<span class="ph-state">${state}</span>` : ''}</button>
      <span class="ph-by">${esc(p.by)}${p.full ? ` <a href="${esc(p.full)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(what)}">Open</a>` : ''}</span>
      <span class="ph-when">${tab === 'photos' ? '' : `${esc(nameOf(p.functionId))}${p.takenAt ? ' · ' : ''}`}${p.takenAt ? esc(dayTime(p.takenAt)) : ''}</span></li>`;
  };
  app.innerHTML = `${weddingHead(w, tab, waiting, staff)}
    <section class="panel">${intro(tab, w.holdUploads, functions, chosen?.id)}
      <ul class="photos">${photos.map(tile).join('')}</ul>
      ${photos.length ? '' : `<p class="empty">${EMPTY[tab]}</p>`}
      ${next ? '<button class="btn ghost small" type="button" id="more">Show more</button>' : ''}
      <p class="err" role="alert" id="err"></p>
    </section>
    <div class="selbar" id="selbar" hidden><span id="seln" role="status"></span><button class="btn link" type="button" id="none">Clear</button><button class="btn link" type="button" id="all">Select all shown</button>
      <span class="selbar-do">${actions.map((a, i) => `<button class="btn small${a.ghost ? ' ghost' : ''}" type="button" data-act="${i}">${a.label}</button>`).join('')}</span></div>`;

  const q = <T extends HTMLElement = HTMLElement>(s: string) => app.querySelector<T>(s)!;
  const err = q('#err');
  const picked = new Set<string>();
  const show = () => {
    app.querySelectorAll<HTMLElement>('[data-photo]').forEach((b) => b.setAttribute('aria-pressed', String(picked.has(b.dataset.photo!))));
    q('#selbar').hidden = !picked.size;
    q('#seln').textContent = `${many(picked.size)} selected`;
  };
  q('.photos').onclick = (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-photo]'); if (!b) return;
    const pid = b.dataset.photo!;
    if (!picked.delete(pid)) picked.add(pid);
    show();
  };
  q('#none').onclick = () => { picked.clear(); show(); };
  q('#all').onclick = () => { photos.forEach((p) => picked.add(p.id)); show(); };

  const more = app.querySelector<HTMLButtonElement>('#more');
  if (more) more.onclick = async () => {
    more.disabled = true; more.textContent = 'Loading…'; err.textContent = '';
    try {
      const r = await functionPhotos(id, chosen!.id, next);
      photos.push(...r.photos); next = r.next;
      q('.photos').insertAdjacentHTML('beforeend', r.photos.map(tile).join(''));
      if (!next) more.remove();
    } catch (e) { err.textContent = errorText(e); }
    more.disabled = false; more.textContent = 'Show more';
  };
  app.querySelectorAll<HTMLButtonElement>('[data-fn]').forEach((b) => {
    b.onclick = () => { photosView(app, id, tab, staff, errorText, b.dataset.fn).catch((e) => { err.textContent = errorText(e); }); };
  });
  const hold = app.querySelector<HTMLInputElement>('#hold');
  if (hold) hold.onchange = async () => {
    hold.disabled = true; err.textContent = '';
    try { await setHoldUploads(id, hold.checked); }
    catch (e) { hold.checked = !hold.checked; err.textContent = errorText(e); }
    hold.disabled = false;
  };
  app.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => {
    b.onclick = async () => {
      const a = actions[Number(b.dataset.act)];
      const all = [...app.querySelectorAll<HTMLButtonElement>('.selbar button, .ph-pick')];
      all.forEach((x) => { x.disabled = true; }); b.textContent = a.doing; err.textContent = '';
      try {
        const done = await a.run([...picked]);
        if (done !== false) return void (location.hash === here && await redraw());
      } catch (e) { err.textContent = errorText(e); }
      all.forEach((x) => { x.disabled = false; }); b.textContent = a.label;
    };
  });
}

const EMPTY: Record<PhotoTab, string> = { photos: 'No photos here yet.', waiting: 'Nothing is waiting for approval.', deleted: 'No hidden or deleted photos.' };

function intro(tab: PhotoTab, held: boolean, functions: WeddingFunction[], chosen?: string): string {
  if (tab === 'waiting') return `<h2>Waiting for approval</h2>
    <label class="check"><input type="checkbox" id="hold"${held ? ' checked' : ''}> Hold uploads for approval</label>
    <p class="note">When this is on, photos from Guests wait here until you approve them. Turning it off doesn’t approve the ones already waiting. Rejected photos go to Deleted.</p>`;
  if (tab === 'deleted') return `<h2>Hidden and deleted</h2>
    <p class="note">Guests can’t see these. Hidden photos stay until you restore them. Deleted photos can be restored for ${KEEP_DELETED_DAYS} days, then Sceno removes them for good.</p>`;
  return `<h2>Photos</h2><p class="note">Select photos to hide or delete them. Both can be undone from Deleted.</p>
    <div class="chips" role="group" aria-label="Function">${functions.map((f) => `<button type="button" class="chip" data-fn="${esc(f.id)}" aria-pressed="${f.id === chosen}">${esc(f.name)}</button>`).join('')}</div>`;
}

/** Asks for the password, then runs `go`. Resolves false if they cancel; a wrong password can be tried again. */
function askPassword(app: HTMLElement, ids: string[], go: (password: string) => Promise<void>, errorText: (e: unknown) => string): Promise<boolean> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'panel ask'; d.setAttribute('aria-labelledby', 'ask-h');
    d.innerHTML = `<form><h2 id="ask-h">Delete ${many(ids.length)} forever?</h2>
      <p class="note">This can’t be undone. Copies already in the Wedding account’s Google Drive stay there.</p>
      <label for="ask-pw">Your password</label><input id="ask-pw" type="password" autocomplete="current-password" required>
      <p class="err" role="alert"></p>
      <div class="actions"><button class="btn ghost small" type="button">Cancel</button><button class="btn small" type="submit">Delete forever</button></div></form>`;
    const pw = d.querySelector('input')!, [cancel, ok] = d.querySelectorAll('button'), msg = d.querySelector('.err')!;
    let done = false, busy = false;
    d.addEventListener('cancel', (ev) => { if (busy) ev.preventDefault(); });
    d.addEventListener('close', () => { d.remove(); resolve(done); });
    cancel.onclick = () => d.close();
    d.querySelector('form')!.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!pw.value) { msg.textContent = 'Enter your password.'; return; }
      busy = true; cancel.disabled = ok.disabled = true; ok.textContent = 'Deleting…'; msg.textContent = '';
      try { await go(pw.value); done = true; d.close(); }
      catch (e) {
        msg.textContent = /invalid-credential|wrong-password/.test(String((e as Error)?.message)) ? 'That password isn’t right. Try again.' : errorText(e);
        busy = false; cancel.disabled = ok.disabled = false; ok.textContent = 'Delete forever';
      }
    };
    app.append(d); d.showModal();
  });
}
