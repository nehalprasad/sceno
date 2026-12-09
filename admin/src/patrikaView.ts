/**
 * The Staff Patrika form (ticket 03): pick a Template, upload the song and set where it starts,
 * fill and crop each photo slot, preview the draft on a phone, then publish and share the Card code.
 * Every change saves to the draft straight away; Guests see nothing until Publish.
 */
import QRCode from 'qrcode';
import { joinLink } from '../../shared/wedding.mjs';
import { issuePasses, listPasses, weddingPage } from './data';
import { clock, cropFor, fileProblem, MAX_ZOOM, mediaPath, missing, panCrop, previewLink, startPoint, TEMPLATES, templateMeta, unpublishedChanges, withTemplate, zoomCrop, zoomOf, type Crop, type PatrikaDoc, type PhotoSlot } from './patrika';
import { loadPatrika, makePreview, mediaUrl, publish, saveDraft, upload } from './patrikaData';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const failText = (e: unknown) => {
  const m = String((e as Error)?.message ?? e);
  if (/not_staff|permission|unauthorized/i.test(m)) return 'This account can’t do that. Only Sceno Staff can build a Patrika.';
  if (/network|unavailable/i.test(m)) return 'Sceno can’t be reached. Check your connection and try again.';
  return `Something went wrong: ${m}`;
};

/** Where the image sits inside its slot frame so that only the crop shows. */
const placeImg = (img: HTMLImageElement, c: Crop) => {
  img.style.width = `${100 / c.w}%`; img.style.height = `${100 / c.h}%`;
  img.style.left = `${(-c.x / c.w) * 100}%`; img.style.top = `${(-c.y / c.h) * 100}%`;
};

export async function patrikaView(app: HTMLElement, id: string) {
  app.innerHTML = '<p class="loading">Loading…</p>';
  const [page, pk] = await Promise.all([weddingPage(id), loadPatrika(id)]);
  if (!page) { app.innerHTML = '<a class="back" href="#/">All Weddings</a><h1>Wedding not found</h1>'; return; }
  const w = page.wedding;
  let draft: PatrikaDoc = pk.draft;
  let published: PatrikaDoc | null = pk.published;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;

  app.innerHTML = `<a class="back" href="#/w/${esc(id)}">Back to the Wedding</a>
  <div class="page-head"><div><h1>Patrika</h1><p class="meta">${esc(w.title)} · <span id="saved" aria-live="polite"></span></p></div></div>
  <div class="pk">
    <div class="pk-steps">
      <section class="panel" aria-labelledby="t-h">
        <div class="step-head"><span class="step-n" aria-hidden="true">1</span><h2 id="t-h">Template</h2></div>
        <p class="note">The design Guests see. Names, Functions and venues come from the Wedding.</p>
        <div class="tpl-grid" role="radiogroup" aria-labelledby="t-h">${TEMPLATES.map((t) => `<label class="tpl">
          <input type="radio" name="tpl" value="${esc(t.id)}" class="sr">
          <img src="/templates/${esc(t.id)}.svg" alt="" width="180" height="300" loading="lazy">
          <span class="tpl-name">${esc(t.name)}</span><span class="tpl-meta">${t.slots.length} photos</span></label>`).join('')}</div>
      </section>
      <section class="panel" aria-labelledby="s-h">
        <div class="step-head"><span class="step-n" aria-hidden="true">2</span><h2 id="s-h">Song</h2></div>
        <div id="song"></div>
      </section>
      <section class="panel" aria-labelledby="p-h">
        <div class="step-head"><span class="step-n" aria-hidden="true">3</span><h2 id="p-h">Photos</h2></div>
        <p class="note">Drag a photo to place it in its frame, and zoom to fit. Each frame has the shape it has in the Patrika.</p>
        <div class="slots" id="slots"></div>
      </section>
    </div>
    <aside class="panel pk-side" aria-labelledby="pub-h">
      <h2 id="pub-h">Preview and publish</h2>
      <div id="ready"></div>
      <div class="pk-act">
        <button class="btn ghost" type="button" id="preview">Preview on phone</button>
        <div id="pv" hidden></div>
        <button class="btn" type="button" id="publish">Publish</button>
      </div>
      <p class="err" role="alert" id="perr"></p>
      <div id="share"></div>
    </aside>
  </div>`;

  // ---------- Saving ----------
  let timer = 0;
  const savedText = (t: string) => { $('#saved').textContent = t; };
  const statusLine = () => savedText(published
    ? `Published, version ${published.version}${unpublishedChanges(draft, published) ? ' · changes not published yet' : ''}`
    : 'Draft, not published');
  const save = () => {
    savedText('Saving…');
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      try { await saveDraft(id, draft); statusLine(); } catch (e) { savedText(`Not saved. ${failText(e)}`); }
    }, 400);
    renderReady();
  };
  const set = (next: PatrikaDoc) => { draft = next; save(); };

  // ---------- 1 Template ----------
  app.querySelectorAll<HTMLInputElement>('input[name=tpl]').forEach((r) => {
    r.checked = r.value === templateMeta(draft.templateId).id;
    r.onchange = () => { set(withTemplate(draft, r.value)); renderSlots(); };
  });

  // ---------- 2 Song ----------
  const songBox = $('#song');
  const pickSong = (label: string) => `<label class="btn ${draft.song ? 'ghost small' : ''} file">${label}<input type="file" accept="audio/*" id="songfile" class="sr"></label>`;
  async function renderSong() {
    if (!draft.song) {
      songBox.innerHTML = `<p class="note">One song plays while Guests scroll. Choose an MP3 or M4A up to 25 MB, then set where it starts.</p>
        ${pickSong('Choose song')}<div class="progress" hidden><span></span></div><p class="err" role="alert" id="serr"></p>`;
    } else {
      songBox.innerHTML = `<audio id="player" controls preload="metadata"></audio>
        <div class="song-start"><div><span class="big num" id="start">${clock(draft.song.startSec)}</span><span class="meta">The song starts here for Guests</span></div>
          <div class="inline"><button class="btn small" type="button" id="setstart">Start here</button><button class="btn ghost small" type="button" id="hear">Play from the start point</button></div></div>
        <p class="note">Play the song, pause where it should begin, then press Start here.</p>
        ${pickSong('Replace song')}<div class="progress" hidden><span></span></div><p class="err" role="alert" id="serr"></p>`;
      const player = $<HTMLAudioElement>('#player');
      mediaUrl(draft.song.path).then((u) => { player.src = u; }).catch((e) => { $('#serr').textContent = failText(e); });
      $('#setstart').onclick = () => {
        const sec = startPoint(player.currentTime, player.duration);
        set({ ...draft, song: { ...draft.song!, startSec: sec } });
        $('#start').textContent = clock(sec);
      };
      $('#hear').onclick = () => { player.currentTime = draft.song!.startSec; void player.play(); };
    }
    $<HTMLInputElement>('#songfile').onchange = async (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const problem = fileProblem(file, 'song');
      if (problem) { $('#serr').textContent = problem; return; }
      const bar = songBox.querySelector<HTMLElement>('.progress')!;
      bar.hidden = false;
      try {
        const path = mediaPath(id, 'song', file);
        await upload(path, file, (f) => { bar.firstElementChild!.setAttribute('style', `width:${Math.round(f * 100)}%`); });
        set({ ...draft, song: { path, startSec: 0 } });
        await renderSong();
      } catch (e) { bar.hidden = true; $('#serr').textContent = failText(e); }
    };
  }

  // ---------- 3 Photos ----------
  const sizes = new Map<string, { width: number; height: number }>();
  function renderSlots() {
    const meta = templateMeta(draft.templateId);
    $('#slots').innerHTML = meta.slots.map((s) => `<div class="slot" data-slot="${esc(s.id)}">
      <div class="frame${draft.photos[s.id] ? '' : ' empty'}" style="aspect-ratio:${s.aspect}" ${draft.photos[s.id] ? `tabindex="0" role="img" aria-label="${esc(s.label)}. Drag or use the arrow keys to move the photo."` : ''}>
        ${draft.photos[s.id] ? '<img alt="" draggable="false">' : '<span>No photo yet</span>'}
        <div class="progress" hidden><span></span></div>
      </div>
      <p class="slot-label">${esc(s.label)}</p>
      ${draft.photos[s.id] ? `<label class="zoom"><span>Zoom</span><input type="range" min="1" max="${MAX_ZOOM}" step="0.01" value="1" aria-label="Zoom ${esc(s.label)}"></label>` : ''}
      <label class="btn ${draft.photos[s.id] ? 'link' : 'ghost small'} file">${draft.photos[s.id] ? 'Replace photo' : 'Choose photo'}<input type="file" accept="image/*" class="sr"></label>
      <p class="err" role="alert"></p>
    </div>`).join('');
    for (const s of meta.slots) wireSlot(s);
  }

  function wireSlot(s: PhotoSlot) {
    const el = app.querySelector<HTMLElement>(`[data-slot="${s.id}"]`)!;
    const err = el.querySelector<HTMLElement>('.err')!;
    el.querySelector<HTMLInputElement>('input[type=file]')!.onchange = async (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const problem = fileProblem(file, 'photo');
      if (problem) { err.textContent = problem; return; }
      const bar = el.querySelector<HTMLElement>('.progress')!;
      bar.hidden = false;
      try {
        const bmp = await createImageBitmap(file);
        const size = { width: bmp.width, height: bmp.height };
        bmp.close();
        const path = mediaPath(id, s.id, file);
        await upload(path, file, (f) => { bar.firstElementChild!.setAttribute('style', `width:${Math.round(f * 100)}%`); });
        sizes.set(path, size);
        set({ ...draft, photos: { ...draft.photos, [s.id]: { path, crop: cropFor(size, s.aspect) } } });
        renderSlots();
      } catch (e) { bar.hidden = true; err.textContent = failText(e); }
    };
    const photo = draft.photos[s.id];
    if (!photo) return;
    const frame = el.querySelector<HTMLElement>('.frame')!;
    const img = frame.querySelector('img')!;
    const zoom = el.querySelector<HTMLInputElement>('input[type=range]')!;
    let crop = photo.crop;
    placeImg(img, crop);
    const commit = () => set({ ...draft, photos: { ...draft.photos, [s.id]: { ...draft.photos[s.id], crop } } });
    const size = () => sizes.get(photo.path) ?? { width: img.naturalWidth, height: img.naturalHeight };
    img.onload = () => {
      if (!sizes.has(photo.path)) sizes.set(photo.path, { width: img.naturalWidth, height: img.naturalHeight });
      zoom.value = String(zoomOf(size(), s.aspect, crop));
    };
    mediaUrl(photo.path).then((u) => { img.src = u; }).catch((e) => { err.textContent = failText(e); });
    zoom.oninput = () => { crop = zoomCrop(size(), s.aspect, crop, Number(zoom.value)); placeImg(img, crop); };
    zoom.onchange = commit;
    let drag: { x: number; y: number } | null = null;
    frame.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY }; frame.setPointerCapture(e.pointerId); frame.classList.add('dragging'); };
    frame.onpointermove = (e) => {
      if (!drag) return;
      const dx = ((drag.x - e.clientX) / frame.clientWidth) * crop.w, dy = ((drag.y - e.clientY) / frame.clientHeight) * crop.h;
      drag = { x: e.clientX, y: e.clientY };
      crop = panCrop(crop, dx, dy); placeImg(img, crop);
    };
    frame.onpointerup = frame.onpointercancel = () => { if (drag) { drag = null; frame.classList.remove('dragging'); commit(); } };
    frame.onkeydown = (e) => {
      const step = 0.04;
      const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
      if (!d) return;
      e.preventDefault();
      crop = panCrop(crop, d[0] * crop.w, d[1] * crop.h); placeImg(img, crop); commit();
    };
  }

  // ---------- Preview and publish ----------
  function renderReady() {
    const left = missing(draft);
    const changes = unpublishedChanges(draft, published);
    $('#ready').innerHTML = left.length
      ? `<p class="note">Still to do before publishing:</p><ul class="todo">${left.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`
      : `<p class="ready-line">${changes ? 'Ready to publish.' : 'Guests see the latest version.'}</p>`;
    const pub = $<HTMLButtonElement>('#publish');
    pub.disabled = left.length > 0 || !changes;
    pub.textContent = published ? 'Publish changes' : 'Publish';
  }

  $('#preview').onclick = async () => {
    const b = $<HTMLButtonElement>('#preview');
    b.disabled = true; b.textContent = 'Making preview…'; $('#perr').textContent = '';
    try {
      clearTimeout(timer); await saveDraft(id, draft); statusLine(); // the preview reads the saved draft
      const { token, expiresAt } = await makePreview(id);
      const link = previewLink(token);
      const pv = $('#pv');
      pv.hidden = false;
      pv.innerHTML = `<canvas class="qr" aria-label="QR code that opens this draft in the Sceno app"></canvas>
        <p class="note">Scan with your phone’s camera to open this draft in the Sceno app. It works until ${esc(time(expiresAt))} and doesn’t publish anything. After more changes, make a new preview.</p>
        <p class="note"><code class="wrap">${esc(link)}</code></p>`;
      await QRCode.toCanvas(pv.querySelector('canvas')!, link, { width: 200, margin: 1, color: { dark: '#2A1A14', light: '#FFFDF8' } });
      b.textContent = 'New preview';
    } catch (e) { $('#perr').textContent = failText(e); b.textContent = 'Preview on phone'; }
    b.disabled = false;
  };

  $('#publish').onclick = async () => {
    const b = $<HTMLButtonElement>('#publish');
    if (published && !confirm('Guests will see these changes the next time they open the Patrika. Publish?')) return;
    b.disabled = true; b.textContent = 'Publishing…'; $('#perr').textContent = '';
    try {
      clearTimeout(timer);
      published = await publish(id, draft, published);
      draft = { ...draft, version: published.version, publishedAt: published.publishedAt };
      statusLine(); renderReady(); await renderShare();
    } catch (e) { $('#perr').textContent = failText(e); renderReady(); }
  };

  async function renderShare() {
    if (!published) { $('#share').innerHTML = ''; return; }
    const passes = await listPasses(id);
    const code = passes.card?.code ?? (await issuePasses(id, 0)).cardCode;
    const link = joinLink(w.joinCode, code);
    $('#share').innerHTML = `<div class="share">
      <h3>Share with Guests</h3>
      <p class="meta">Card code</p><p class="share-code">${esc(code)}</p>
      <canvas class="qr" aria-label="QR code for the Wedding link"></canvas>
      <p class="note"><code class="wrap" id="sharelink">${esc(link)}</code></p>
      <button class="btn ghost small" type="button" id="copy">Copy link</button>
    </div>`;
    await QRCode.toCanvas($<HTMLCanvasElement>('#share canvas'), link, { width: 200, margin: 1, color: { dark: '#2A1A14', light: '#FFFDF8' } });
    $('#copy').onclick = async () => {
      await navigator.clipboard.writeText(link);
      $('#copy').textContent = 'Copied';
      setTimeout(() => { $('#copy').textContent = 'Copy link'; }, 1600);
    };
  }

  statusLine();
  renderReady();
  renderSlots();
  await Promise.all([renderSong(), renderShare()]);
}
