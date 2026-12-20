import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './style.css';
import QRCode from 'qrcode';
import flatpickr from 'flatpickr';
import 'flatpickr/dist/flatpickr.css';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { createWedding, updateWedding, FUNCTIONS, FUNCTIONS_HI, MAX_DAYS, joinLink, WeddingFormError, type WeddingForm } from '../../shared/wedding.mjs';
import { auth, call, emulated } from './firebase';
import { answerCodeRequest, changeCardCode, issuePasses, listCodeRequests, listPasses, myWeddings, weddingAccount, weddingPage, type CodeRequest, type PersonalPass, type Wedding } from './data';
import { adminRows, dateRange, dayTime, editForm, isRepresentative, isStaff, STATUS_LABEL, weddingStatus } from './model';
import { patrikaView } from './patrikaView';
import { weddingAccountCard, wireWeddingAccount } from './weddingAccount';

const app = document.getElementById('app')!;
const who = document.getElementById('who')!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const show = (html: string) => { app.innerHTML = html; app.querySelector<HTMLElement>('[autofocus]')?.focus(); };
const loading = () => show('<p class="loading">Loading…</p>');
const errorText = (e: unknown) => {
  const m = String((e as Error)?.message ?? e);
  if (/not_representative|not_allowed|permission/i.test(m)) return 'This account can’t do that. Only Representatives can.';
  if (/invalid-credential|wrong-password|user-not-found/i.test(m)) return 'That email and password don’t match. Check both and try again.';
  if (/network|unavailable/i.test(m)) return 'Sceno can’t be reached. Check your connection and try again.';
  return `Something went wrong: ${m}`;
};

let user: User | null = null;
let rep = false;
/** Staff (claim staff: true) also build each Wedding's Patrika. */
let staff = false;

// ---------- Sign in ----------
function signInView(msg = '') {
  who.innerHTML = '';
  show(`<section class="narrow">
    <h1>Sign in</h1>
    <p class="lede">For Sceno Representatives, who set up each Wedding for the Couple.</p>
    <form id="f" class="panel" novalidate>
      <label for="em">Email</label><input id="em" type="email" autocomplete="username" required autofocus>
      <label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required>
      <p class="err" role="alert">${esc(msg)}</p>
      <button class="btn" type="submit">Sign in</button>
    </form>
    ${emulated ? '<p class="note">Local emulators. Make a Representative with <code>node scripts/make-representative.mjs you@example.com password</code>.</p>' : ''}
  </section>`);
  $('#f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $<HTMLButtonElement>('#f button');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try { await signInWithEmailAndPassword(auth, $<HTMLInputElement>('#em').value.trim(), $<HTMLInputElement>('#pw').value); }
    catch (e) { signInView(errorText(e)); }
  });
}

function refusedView() {
  show(`<section class="narrow">
    <h1>Representatives only</h1>
    <p class="lede">${esc(user?.email)} isn’t a Sceno Representative, so it can’t set up Weddings here. If it should be, ask Sceno to make it one, then sign in again.</p>
    <button class="btn ghost" id="out" type="button">Sign out</button>
  </section>`);
  $('#out').onclick = () => signOut(auth);
}

// ---------- Weddings list ----------
async function listView() {
  loading();
  const ws = await myWeddings(user!.uid);
  show(`<div class="page-head"><h1>Your Weddings</h1>${ws.length ? '<a class="btn" href="#/new">New Wedding</a>' : ''}</div>
    ${ws.length ? `<ul class="list">${ws.map((w) => {
      const st = weddingStatus(w.startsAt, w.endsAt);
      return `<li><a href="#/w/${esc(w.id)}">
        <span class="couple">${esc(w.title)}</span>
        <span class="meta">${esc(dateRange(w.startsAt, w.endsAt))} · ${esc(w.city)}</span>
        <span class="status s-${st}">${STATUS_LABEL[st]}</span></a></li>`;
    }).join('')}</ul>`
    : `<div class="empty"><p>No Weddings yet. Set one up for a Couple and you’ll get its Pass codes and table card.</p><a class="btn" href="#/new">New Wedding</a></div>`}`);
}

// ---------- New Wedding ----------
function fnRow(name: string, i: number) {
  return `<div class="fn" data-fn="${esc(name)}">
    <label class="check"><input type="checkbox" id="fn${i}"> <span>${esc(name)}<span class="hi"> · ${esc(FUNCTIONS_HI[name] ?? '')}</span></span></label>
    <div class="fn-fields" hidden>
      <div><label for="fnat${i}">Date and time</label><input id="fnat${i}" data-when placeholder="Pick a date and time"></div>
      <div><label for="fnv${i}">Venue</label><input id="fnv${i}" placeholder="Leave empty to use the city"></div>
      <div class="pin"><label for="fnm${i}">Maps pin</label><input id="fnm${i}" type="url" inputmode="url" placeholder="Paste the venue’s Google Maps link"></div>
    </div></div>`;
}
const adminInput = (n: number, phone = '') => `<div class="admin-row"><label class="sr" for="ad${n}">Admin phone ${n + 1}</label><input id="ad${n}" type="tel" inputmode="tel" placeholder="+91 98111 11111" value="${esc(phone)}" data-admin><button class="btn link" type="button" data-remove>Remove</button></div>`;
const FIELD_MSG: Record<string, string> = {
  couple: 'Enter both names of the Couple.', city: 'Enter the city.', from: 'Choose the first day.',
  to: `The last day must be on or after the first, and within ${MAX_DAYS} days.`, admins: 'Check the admins’ phone numbers. Use the full number, like +91 98111 11111.',
  functions: 'Check the functions’ dates and times.',
  map: 'Paste the whole Maps link, starting with https://.',
};

/** Why the backend refused, in words; "has_photos:Pheras" and "outside:Haldi" name the function. */
function refusal(e: unknown) {
  const m = String((e as Error)?.message ?? e);
  if (e instanceof WeddingFormError && e.field === 'map') return `${e.fn}’s Maps pin isn’t a link. ${FIELD_MSG.map}`;
  if (e instanceof WeddingFormError) return e.fn && e.field === 'functions' ? `${e.fn}’s date and time must fall within the Wedding dates.` : FIELD_MSG[e.field] ?? errorText(e);
  const named = m.match(/^(has_photos|outside):(.+?)(?: \[\d+\])?$/);
  if (named?.[1] === 'has_photos') return `${named[2]} already has photos, so it can’t be removed. Tick it again to keep it.`;
  if (named?.[1] === 'outside') return `${named[2]}’s date and time must fall within the Wedding dates.`;
  return /^phone/.test(m) ? FIELD_MSG.admins : /^dates/.test(m) ? FIELD_MSG.to : errorText(e);
}

const newView = () => formView();

/** The New Wedding form; given a saved Wedding, the same form filled in to edit it. */
function formView(edit?: { id: string; form: ReturnType<typeof editForm> }) {
  const f = edit?.form;
  const back = edit ? `<a class="back" href="#/w/${esc(edit.id)}">Back to the Wedding</a>` : '<a class="back" href="#/">All Weddings</a>';
  show(`${back}<h1>${edit ? 'Edit Wedding' : 'New Wedding'}</h1>
  <form id="f" novalidate>
    <section class="panel"><h2>Couple</h2>
      <div class="grid2"><div><label for="c0">Name</label><input id="c0" autocomplete="off" autofocus value="${esc(f?.couple[0])}"></div><div><label for="c1">Name</label><input id="c1" autocomplete="off" value="${esc(f?.couple[1])}"></div></div>
      <div class="grid2"><div><label for="dates">Wedding dates</label><input id="dates" placeholder="Pick the first and last day"><input type="hidden" id="from"><input type="hidden" id="to"></div><div><label for="city">City</label><input id="city" value="${esc(f?.city)}"></div></div>
    </section>
    <section class="panel"><h2>Functions</h2><p class="note">Tick the ones this Wedding has. Leave the time empty if it isn’t fixed yet; the Couple’s admins can add it later.</p>
      <div class="fn-grid">${FUNCTIONS.map(fnRow).join('')}</div>
      ${edit ? '' : '<label class="check"><input type="checkbox" id="priv"> Pheras for family only</label>'}
    </section>
    <section class="panel"><h2>Admins</h2><p class="note">Phone numbers of the people who run the Wedding in the app with you, usually the Couple or their family.</p>
      <div id="admins">${(f?.admins.length ? f.admins : ['']).map((p, i) => adminInput(i, p)).join('')}</div>
      <button class="btn ghost small" type="button" id="addAdmin">Add admin</button>
    </section>
    ${edit ? '' : `<section class="panel"><h2>Gate passes</h2>
      <p class="note">The Wedding gets one card code for the table card, QR and invite. Personal codes each let one Guest in.</p>
      <label for="passes">Personal codes to issue now</label><input id="passes" type="number" min="0" max="500" value="20" class="short">
    </section>`}
    <p class="err" role="alert" id="err"></p>
    <div class="actions"><a class="btn ghost" href="${edit ? `#/w/${esc(edit.id)}` : '#/'}">Cancel</a><button class="btn" type="submit">${edit ? 'Save' : 'Create Wedding'}</button></div>
  </form>`);
  app.querySelectorAll<HTMLElement>('.fn').forEach((row) => {
    const box = row.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    box.onchange = () => { row.querySelector<HTMLElement>('.fn-fields')!.hidden = !box.checked; };
  });
  // Calendars: one range for the Wedding, then each function's date and time inside it (12-hour).
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const whens = [...app.querySelectorAll<HTMLInputElement>('[data-when]')].map((el) => flatpickr(el, {
    enableTime: true, time_24hr: false, minuteIncrement: 15, dateFormat: 'Y-m-d\\TH:i', altInput: true, altFormat: 'D j M, h:i K',
  }));
  const range = flatpickr($<HTMLInputElement>('#dates'), {
    mode: 'range', dateFormat: 'Y-m-d', altInput: true, altFormat: 'j M Y', minDate: edit ? undefined : 'today',
    onChange: (sel) => {
      $<HTMLInputElement>('#from').value = sel[0] ? ymd(sel[0]) : '';
      $<HTMLInputElement>('#to').value = sel[1] ? ymd(sel[1]) : sel[0] ? ymd(sel[0]) : '';
      const end = sel[1] ?? sel[0];
      // Editing: bounds would silently clear a saved time; Save names any function left outside the dates instead.
      whens.forEach((w) => { if (!edit) { w.set('minDate', sel[0] ?? null); w.set('maxDate', end ? new Date(end.getTime() + 86399999) : null); } if (sel[0]) w.jumpToDate(sel[0]); });
    },
  });
  if (f) { // fill in the saved Wedding: dates first, so each function's calendar is bounded by them
    range.setDate([f.from, f.to], true);
    for (const fn of f.functions) {
      const i = FUNCTIONS.indexOf(fn.name);
      if (i < 0) continue;
      const box = $<HTMLInputElement>(`#fn${i}`);
      box.checked = true; box.dispatchEvent(new Event('change'));
      if (fn.at) whens[i].setDate(fn.at, true);
      $<HTMLInputElement>(`#fnv${i}`).value = fn.venue === f.city ? '' : fn.venue;
      $<HTMLInputElement>(`#fnm${i}`).value = fn.mapLink;
    }
  }
  let n = Math.max(1, f?.admins.length ?? 0);
  $('#addAdmin').onclick = () => { $('#admins').insertAdjacentHTML('beforeend', adminInput(n)); $<HTMLInputElement>(`#ad${n++}`).focus(); };
  $('#admins').onclick = (ev) => { const b = (ev.target as HTMLElement).closest('[data-remove]'); if (b) b.parentElement!.remove(); };
  $('#f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = (id: string) => $<HTMLInputElement>(`#${id}`).value;
    const form: WeddingForm = {
      couple: [v('c0'), v('c1')], city: v('city'), from: v('from'), to: v('to'), private: !edit && $<HTMLInputElement>('#priv').checked,
      functions: FUNCTIONS.map((name, i) => ({ name, at: v(`fnat${i}`), venue: v(`fnv${i}`), mapLink: v(`fnm${i}`), on: $<HTMLInputElement>(`#fn${i}`).checked }))
        .filter((f) => f.on).map(({ name, at, venue, mapLink }) => ({ name, at, venue, mapLink })),
      admins: [...app.querySelectorAll<HTMLInputElement>('[data-admin]')].map((i) => i.value),
    };
    const err = $('#err');
    const label = edit ? 'Save' : 'Create Wedding';
    if (edit) {
      const timed = edit.form.functions.some((x) => x.at);
      if (timed && (form.from !== edit.form.from || form.to !== edit.form.to)
        && !confirm('Some functions already have a date and time. Change the Wedding dates anyway? Check each function’s time before saving.')) return;
      const btn = $<HTMLButtonElement>('#f button[type=submit]');
      btn.disabled = true; btn.textContent = 'Saving…'; err.textContent = '';
      try { await updateWedding(call, edit.id, form); location.hash = `#/w/${edit.id}`; }
      catch (e) { err.textContent = refusal(e); btn.disabled = false; btn.textContent = label; }
      return;
    }
    const passes = Number(v('passes'));
    if (!Number.isInteger(passes) || passes < 0 || passes > 500) { err.textContent = 'Issue between 0 and 500 personal codes.'; return; }
    const btn = $<HTMLButtonElement>('#f button[type=submit]');
    btn.disabled = true; btn.textContent = 'Creating…'; err.textContent = '';
    try {
      const { id } = await createWedding(call, form, passes);
      location.hash = `#/w/${id}`;
    } catch (e) {
      err.textContent = refusal(e);
      btn.disabled = false; btn.textContent = label;
    }
  });
}

// ---------- Wedding page ----------
async function weddingView(id: string) {
  loading();
  const [page, passes, requests, account] = await Promise.all([weddingPage(id), listPasses(id), listCodeRequests(id), weddingAccount(id)]);
  if (!page) { show('<a class="back" href="#/">All Weddings</a><h1>Wedding not found</h1>'); return; }
  const { wedding: w, functions, members } = page;
  const st = weddingStatus(w.startsAt, w.endsAt);
  const admins = adminRows(members, w.representativeId);
  const card = passes.card;
  const used = passes.personal.filter((p) => p.used).length;
  show(`<a class="back noprint" href="#/">All Weddings</a>
  <div class="page-head noprint"><div><h1>${esc(w.title)}</h1><p class="meta">${esc(dateRange(w.startsAt, w.endsAt))} · ${esc(w.city)} · ${w.guests} in the Wedding</p></div><div class="head-actions"><span class="status s-${st}">${STATUS_LABEL[st]}</span><a class="btn ghost small" href="#/w/${esc(w.id)}/edit">Edit</a>${staff ? `<a class="btn small" href="#/w/${esc(w.id)}/patrika">Patrika</a>` : ''}</div></div>
  ${requestsPanel(requests, w)}
  <div class="cols noprint">
    <section class="panel" aria-labelledby="pc-h">
      <div class="panel-head"><h2 id="pc-h">Personal codes</h2><span class="count">${used} of ${passes.personal.length} used</span></div>
      <p class="note">Each one lets one Guest in, once. Send it to a single Guest or family; for everyone else there’s the card code.</p>
      ${passes.personal.length ? `<ul class="pcodes">${passes.personal.map((p) => personalItem(p, w.joinCode)).join('')}</ul>` : '<p class="note">No personal codes yet.</p>'}
      <form id="more" class="inline"><label for="n">Issue more</label><input id="n" type="number" min="1" max="500" value="10" class="short"><button class="btn ghost small" type="submit">Issue</button></form>
      <p class="err" role="alert" id="perr"></p>
    </section>
    <div class="stack">
      <section class="panel" aria-labelledby="fn-h"><h2 id="fn-h">Functions</h2>
        <ul class="fns">${functions.map((f) => `<li><span class="fn-name">${esc(f.name)}</span><span class="meta">${f.timeTbd ? 'Time not set' : esc(dayTime(f.startsAt))} · ${esc(f.place)}${f.mapLink ? ` · <a href="${esc(f.mapLink)}" target="_blank" rel="noopener">Map</a>` : ''}</span></li>`).join('')}</ul>
      </section>
      <section class="panel" aria-labelledby="ad-h"><h2 id="ad-h">Admins</h2>
        ${admins.length ? `<table class="admins"><tbody>${admins.map((a) => `<tr><td class="num">${esc(a.phone)}</td><td>${esc(a.name)}</td><td class="${a.joined ? 'ok' : 'wait'}">${a.joined ? 'Joined' : 'Not yet'}</td></tr>`).join('')}</tbody></table>`
          : '<p class="note">No admins besides you.</p>'}
      </section>
      ${weddingAccountCard(account, w.photos)}
    </div>
  </div>
  <section class="panel card-panel" aria-labelledby="tc-h">
    <div class="panel-head noprint"><div><h2 id="tc-h">Table card</h2>${card ? `<p class="meta" id="joined">Joined: ${card.joined}</p>` : ''}</div>
      <div class="head-actions">${card ? '<button class="btn ghost small" type="button" id="change">Change card code</button><button class="btn small" type="button" id="print">Print card</button>' : ''}</div></div>
    ${card ? `<div class="tent">
      <p class="tent-couple">${esc(w.title)}</p><p class="tent-meta">${esc(dateRange(w.startsAt, w.endsAt))} · ${esc(w.city)}</p>
      <img class="qr" id="qr" alt="QR code that opens Sceno with card code ${esc(card.code)}" width="200" height="200">
      <p class="tent-line">Scan to see the plan and share photos</p>
      <p class="tent-code" id="cardcode">${esc(card.code)}</p>
      <p class="tent-small">Or open Sceno and enter the Pass code</p>
    </div>
    <p class="note noprint">The card code works for any number of Guests. Use it on the table card, the QR and the WhatsApp invite. The QR opens <code>${esc(joinLink(w.joinCode, card.code))}</code></p>`
    : '<p class="note">This Wedding has no card code yet. Run <code>node scripts/migrate-pass-kinds.mjs</code> to give it one.</p>'}
    <p class="err noprint" role="alert" id="cerr"></p>
  </section>`);
  if (card) {
    $<HTMLImageElement>('#qr').src = await QRCode.toDataURL(joinLink(w.joinCode, card.code), { margin: 1, width: 400, color: { dark: '#2A1A14', light: '#FFFDF8' } });
    $('#print').onclick = () => print();
    $('#change').onclick = async () => {
      if (!confirm(`Change the card code? ${card.code} and its QR stop working straight away, so any printed table cards and invites already sent need the new code. Guests already in the Wedding stay in.`)) return;
      const btn = $<HTMLButtonElement>('#change');
      btn.disabled = true; btn.textContent = 'Changing…';
      try { await changeCardCode(id); await weddingView(id); }
      catch (e) { $('#cerr').textContent = errorText(e); btn.disabled = false; btn.textContent = 'Change card code'; }
    };
  }
  wireWeddingAccount(app, id, account, () => weddingView(id));
  app.querySelectorAll<HTMLButtonElement>('button[data-copy]').forEach((b) => {
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy!); b.textContent = 'Copied'; }
      catch { b.textContent = 'Copy failed'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1600);
    };
  });
  app.querySelectorAll<HTMLButtonElement>('button[data-req]').forEach((b) => {
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Making code…';
      try { await answerCodeRequest(id, b.dataset.req!); await weddingView(id); }
      catch (e) { $('#rerr').textContent = errorText(e); b.disabled = false; b.textContent = 'Make new code'; }
    };
  });
  $('#more').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const n = Number($<HTMLInputElement>('#n').value);
    const btn = $<HTMLButtonElement>('#more button');
    if (!Number.isInteger(n) || n < 1 || n > 500) { $('#perr').textContent = 'Issue between 1 and 500 at a time.'; return; }
    btn.disabled = true; btn.textContent = 'Issuing…';
    try { await issuePasses(id, n); await weddingView(id); }
    catch (e) { $('#perr').textContent = errorText(e); btn.disabled = false; btn.textContent = 'Issue'; }
  });
}
const requestsPanel = (rs: CodeRequest[], w: Wedding) => {
  if (!rs.length) return '';
  const open = rs.filter((r) => r.status === 'open').length;
  const row = (r: CodeRequest) => {
    const why = r.reason === 'off' ? `${esc(r.passCode)} was turned off` : `${esc(r.passCode)} was used by someone else`;
    const when = r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    if (!r.sentCode) return `<li><span class="num">${esc(r.phone)}</span><span class="meta">${why} · ${esc(when)}</span>
      <span class="row-actions"><button class="btn small" type="button" data-req="${esc(r.id)}">Make new code</button></span></li>`;
    const text = encodeURIComponent(`Sceno has sent you a wedding invite code for the ${w.title} wedding on ${dateRange(w.startsAt, w.endsAt)}. Your code: ${r.sentCode}. Open ${joinLink(w.joinCode, r.sentCode)} or enter it in the Sceno app.`);
    const wa = r.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
    return `<li class="is-used"><span class="num">${esc(r.phone)}</span><span class="meta">New code <code>${esc(r.sentCode)}</code> · ${r.whatsapp ? 'Sent on WhatsApp' : 'Not sent yet: send it yourself'}</span>
      <span class="row-actions"><a class="btn link" href="https://wa.me/${wa}?text=${text}" target="_blank" rel="noopener">WhatsApp</a><a class="btn link" href="sms:${esc(r.phone)}?&body=${text}">Message</a></span></li>`;
  };
  return `<section class="panel noprint" aria-labelledby="rq-h">
    <div class="panel-head"><h2 id="rq-h">Code requests</h2><span class="count">${open} waiting</span></div>
    <p class="note">Guests whose Pass code was used by someone else or turned off. Make new code sends it to them on WhatsApp from Sceno’s number. If that can’t go, send it yourself with the WhatsApp or Message link.</p>
    <ul class="pcodes">${rs.map(row).join('')}</ul>
    <p class="err" role="alert" id="rerr"></p>
  </section>`;
};
const personalItem = (p: PersonalPass, joinCode: string) => {
  const link = joinLink(joinCode, p.code);
  const who = p.used ? (p.usedByName ? `Used by ${esc(p.usedByName)}` : 'Used') : 'Unused';
  return `<li class="${p.used ? 'is-used' : ''}"><code>${esc(p.code.replace(/(.{4})/, '$1 '))}</code>
    <span class="state">${who}</span>
    <span class="row-actions"><button class="btn link" type="button" data-copy="${esc(p.code)}" aria-label="Copy ${esc(p.code)}">Copy</button><a class="btn link" href="https://wa.me/?text=${encodeURIComponent(`Your personal Sceno Gate pass: ${link}`)}" target="_blank" rel="noopener" aria-label="Share ${esc(p.code)} on WhatsApp">Share</a></span></li>`;
};

// ---------- Routing ----------
async function route() {
  if (!user) return signInView();
  if (!rep) return refusedView();
  const h = location.hash;
  try {
    staff = isStaff((await user.getIdTokenResult()).claims);
    const pk = h.match(/^#\/w\/([\w-]+)\/patrika$/);
    if (pk) return staff ? await patrikaView(app, pk[1]) : show('<h1>Staff only</h1><p class="lede">Only Sceno Staff build a Wedding’s Patrika.</p>');
    if (h === '#/new') return newView();
    const editing = h.match(/^#\/w\/([\w-]+)\/edit$/);
    if (editing) { loading(); const page = await weddingPage(editing[1]); return page ? formView({ id: editing[1], form: editForm(page) }) : show('<a class="back" href="#/">All Weddings</a><h1>Wedding not found</h1>'); }
    const m = h.match(/^#\/w\/([\w-]+)$/);
    if (m) return await weddingView(m[1]);
    return await listView();
  } catch (e) { show(`<h1>Couldn’t load this</h1><p class="err">${esc(errorText(e))}</p><a class="btn ghost" href="#/">All Weddings</a>`); }
}

onAuthStateChanged(auth, async (u) => {
  user = u;
  try {
    rep = u ? isRepresentative((await u.getIdTokenResult(true)).claims) : false;
  } catch {
    // The saved session points at an account that no longer exists (e.g. emulators were reset): start over.
    await signOut(auth);
    return;
  }
  who.innerHTML = u ? `<span>${esc(u.email)}</span><button class="btn link light" type="button" id="signout">Sign out</button>` : '';
  document.getElementById('signout')?.addEventListener('click', () => signOut(auth));
  route();
});
addEventListener('hashchange', route);
