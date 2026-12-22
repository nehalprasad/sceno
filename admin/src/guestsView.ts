/** The Guests tab of a Wedding (ticket v2/10): who has joined, who counts as Family, and removing them. */
import { weddingPage } from './data';
import { guestRows } from './model';
import { removeGuest, setFamily, waitingCount } from './moderation';
import { esc, weddingHead } from './weddingTabs';

const day = (d: Date) => d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });

export async function guestsView(app: HTMLElement, id: string, staff: boolean, errorText: (e: unknown) => string): Promise<void> {
  const here = location.hash;
  const [page, waiting] = await Promise.all([weddingPage(id), waitingCount(id)]);
  if (location.hash !== here) return;
  if (!page) { app.innerHTML = '<a class="back" href="#/">All Weddings</a><h1>Wedding not found</h1>'; return; }
  const rows = guestRows(page.members);
  app.innerHTML = `${weddingHead(page.wedding, 'guests', waiting, staff)}
    <section class="panel"><div class="panel-head"><h2>Guests</h2><span class="count">${rows.length} joined</span></div>
      <p class="note">Everyone who has joined. A Guest has no name until they fill in their Bio. Tick Family for those who may see Functions kept for family only, and their photos.</p>
      ${rows.length ? `<label for="find">Find a Guest</label><input id="find" type="search" autocomplete="off">
      <ul class="guests">${rows.map((g) => `<li data-name="${esc(g.name.toLowerCase())}"><span class="fn-name">${g.name ? esc(g.name) : 'No name yet'}</span>
        <span class="meta">${g.uploads} photo${g.uploads === 1 ? '' : 's'}${g.joinedAt ? ` · Joined ${esc(day(g.joinedAt))}` : ''}</span>
        <label class="check"><input type="checkbox" data-family="${esc(g.uid)}" aria-label="Family: ${esc(g.name || 'Guest with no name')}"${g.family ? ' checked' : ''}> Family</label>
        <button class="btn link" type="button" data-remove="${esc(g.uid)}" aria-label="Remove ${esc(g.name || 'Guest with no name')} from Wedding">Remove from Wedding</button></li>`).join('')}</ul>
      <p class="empty" id="nomatch" hidden>No Guest by that name.</p>` : '<p class="empty">No Guests have joined yet.</p>'}
      <p class="err" role="alert" id="err"></p>
    </section>`;
  const items = [...app.querySelectorAll<HTMLElement>('.guests li')];
  const find = app.querySelector<HTMLInputElement>('#find');
  if (find) find.oninput = () => {
    const want = find.value.trim().toLowerCase();
    items.forEach((li) => { li.hidden = !li.dataset.name!.includes(want); });
    app.querySelector<HTMLElement>('#nomatch')!.hidden = items.some((li) => !li.hidden);
  };
  const err = app.querySelector<HTMLElement>('#err')!;
  app.querySelectorAll<HTMLInputElement>('[data-family]').forEach((box) => {
    box.onchange = async () => {
      box.disabled = true; err.textContent = '';
      try { await setFamily(id, box.dataset.family!, box.checked); }
      catch (e) { box.checked = !box.checked; err.textContent = errorText(e); }
      box.disabled = false;
    };
  });
  app.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((b) => {
    b.onclick = async () => {
      const g = rows.find((r) => r.uid === b.dataset.remove)!;
      if (!confirm(`Remove ${g.name || 'this Guest'} from the Wedding? They can’t see it any more, but their photos stay. They can come back with a Pass code they still have, so change the card code too if they used it.`)) return;
      b.disabled = true; b.textContent = 'Removing…';
      try {
        await removeGuest(id, g.uid);
        if (location.hash === here) await guestsView(app, id, staff, errorText);
      } catch (e) { err.textContent = errorText(e); b.disabled = false; b.textContent = 'Remove from Wedding'; }
    };
  });
}
