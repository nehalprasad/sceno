/**
 * Decision 03, settled: each Wedding gets its own Google account on Sceno's Workspace domain, and every photo is copied
 * into its Drive (functions/src/weddingAccount.ts). This card shows the address and how the copying is going, and lets
 * the Representative make a temporary password to hand to the Couple.
 */
import { newWeddingAccountPassword, setUpWeddingAccount, type WeddingAccount } from './data';
import { emulated } from './firebase';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const head = (tag: string) => `<div class="panel-head"><h2 id="acct-h">Wedding account</h2>${tag ? `<span class="tag">${tag}</span>` : ''}</div>`;
const foot = '<div id="acct-pwbox"></div><p class="err" role="alert" id="acct-err"></p>';

export function weddingAccountCard(a: WeddingAccount | null, photos: number): string {
  const wrap = (body: string, muted = false) => `<section class="panel${muted ? ' muted-panel' : ''}" aria-labelledby="acct-h">${body}${foot}</section>`;
  if (!a) return wrap(`${head('')}
    <p class="note">This Wedding was set up before Wedding accounts. Make one to give the Couple their own Google account with every photo in its Drive.</p>
    <button class="btn small" type="button" id="acct-setup">Make Wedding account</button>`, true);
  switch (a.status) {
    case 'creating': return wrap(`${head('Being made')}
      <p class="note">Sceno is making the Google account${a.email ? ` <strong>${esc(a.email)}</strong>` : ''}. This takes a minute or two.</p>
      <button class="btn ghost small" type="button" id="acct-refresh">Refresh</button>`, true);
    case 'retrying': return wrap(`${head('Not ready yet')}
      <p class="note">${a.email ? `<strong>${esc(a.email)}</strong> isn’t ready yet. ` : ''}Sceno tries again every hour. Last problem: ${esc(a.error)}</p>
      <button class="btn ghost small" type="button" id="acct-setup">Try now</button>`, true);
    case 'failed': return wrap(`${head('Not made')}
      <p class="note">Sceno stopped trying after a day. Last problem: ${esc(a.error)}</p>
      <button class="btn small" type="button" id="acct-setup">Try again</button>`, true);
    case 'not_set_up': return wrap(`${head('Waiting for Google')}
      <p class="note">Sceno’s Google Workspace isn’t connected yet, so the account will be made once it is. Photos stay in Sceno until then.</p>
      <button class="btn ghost small" type="button" id="acct-setup">Try again</button>`, true);
    case 'ready': return wrap(`${head(emulated ? 'Local test' : 'Ready')}
      <p class="acct-email"><strong>${esc(a.email)}</strong> <button class="btn ghost small" type="button" data-copy="${esc(a.email)}">Copy</button></p>
      <p class="note">${a.copied} of ${photos} photos copied to its Google Drive, a folder for each Function. They stay there even if they’re deleted in Sceno, until the Couple remove them.${emulated ? ' (Local test: the “Drive” is a folder in the Storage emulator, not a real Google account.)' : ''}</p>
      ${a.needsRetry ? '<p class="note">Some photos didn’t copy. Sceno tries again every hour.</p>' : ''}
      <div class="head-actions"><button class="btn small" type="button" id="acct-pw">${a.passwordSetAt ? 'Make a new password' : 'Make a password for the Couple'}</button>
      <button class="btn ghost small" type="button" id="acct-setup">Copy missing photos</button></div>`);
  }
}

/** Buttons on the card. `refresh` redraws the Wedding page. */
export function wireWeddingAccount(root: HTMLElement, weddingId: string, a: WeddingAccount | null, refresh: () => Promise<void>) {
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s);
  const err = (e: unknown) => { const el = q('#acct-err'); if (el) el.textContent = `Something went wrong: ${String((e as Error)?.message ?? e)}`; };
  const refreshBtn = q<HTMLButtonElement>('#acct-refresh');
  if (refreshBtn) refreshBtn.onclick = () => refresh();
  const setup = q<HTMLButtonElement>('#acct-setup');
  if (setup) setup.onclick = async () => {
    const label = setup.textContent; setup.disabled = true; setup.textContent = a?.status === 'ready' ? 'Copying…' : 'Working…';
    try { await setUpWeddingAccount(weddingId); await refresh(); }
    catch (e) { err(e); setup.disabled = false; setup.textContent = label; }
  };
  const pw = q<HTMLButtonElement>('#acct-pw');
  if (pw) pw.onclick = async () => {
    if (a?.passwordSetAt && !confirm('Make a new password? The one the Couple use now stops working straight away, so only do this if they ask.')) return;
    pw.disabled = true;
    try {
      const r = await newWeddingAccountPassword(weddingId);
      q('#acct-pwbox')!.innerHTML = `<div class="pwbox"><p class="note">Give the Couple this address and password. Google asks them to choose their own when they first sign in at <strong>accounts.google.com</strong>. Sceno doesn’t keep it, so it isn’t shown again.</p>
        <p><code>${esc(r.email)}</code></p><p><code class="pw">${esc(r.password)}</code> <button class="btn ghost small" type="button" id="acct-pwcopy">Copy password</button></p></div>`;
      q<HTMLButtonElement>('#acct-pwcopy')!.onclick = async (ev) => {
        const b = ev.currentTarget as HTMLButtonElement;
        try { await navigator.clipboard.writeText(r.password); b.textContent = 'Copied'; } catch { b.textContent = 'Copy failed'; }
      };
    } catch (e) { err(e); }
    pw.disabled = false;
  };
}
