// „Meine Reiseplanung“: Route wählen, Richtung, Nächte, Tage anpassen, prüfen, als PDF/Word mitnehmen.
import { esc, S, A, inline, paras, icon, CATS, MODES, gmapsSearch, gmapsDir, fmtDate, fmtDateLong, slug, WD } from './shared.js?v=f97c3f30';
import * as L from './bk-logik.js?v=f97c3f30';
import { svgMap } from './geo.js?v=f97c3f30';

let C = null; // { D, K, V, pic, foto }
const PFX = 'vn27.reise.';
const HILFE_KEY = 'vn27.hilfe.reise';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nN = (n) => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`;
const d2 = (d) => (d ? `${WD[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.` : '');
const dLang = (d) => (d ? fmtDateLong(d) : '');

export function initReise(ctx) {
  C = ctx;
  C.K = L.katalog(A(ctx.D.baukasten));
  C.V = ctx.D.v;
  C.gegen = ctx.D.umgedreht || {};
}
const VAR = (id) => C.V[id];
const gegenrichtung = (id) => C.gegen[id] || Object.entries(C.gegen).find(([, r]) => r === id)?.[0] || null;
const istUmgedreht = (id) => Object.values(C.gegen).includes(id);
const basisLabel = (b) => { if (!b) return 'Eigene Route'; const v = VAR(b.v); if (!v) return 'Eigene Route'; return `Variante ${v.buchstabe}${istUmgedreht(b.v) ? ', umgedreht' : ''}`; };

// ---------- Speicher ----------
export function alleReisen() {
  const out = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PFX) && k !== HILFE_KEY) { try { const p = JSON.parse(localStorage.getItem(k)); if (p?.format === 'vn27-reise') out.push(p); } catch { /* */ } } } } catch { /* */ }
  return out.sort((a, b) => String(b.geaendert).localeCompare(String(a.geaendert)));
}
const laden = (id) => { try { return JSON.parse(localStorage.getItem(PFX + id) || 'null'); } catch { return null; } };
function speichern(p) {
  p.geaendert = new Date().toISOString();
  try { localStorage.setItem(PFX + p.id, JSON.stringify(p)); return true; } catch { return false; }
}
function dauerhaft() { try { navigator.storage?.persist?.(); } catch { /* */ } }

// ---------- Kleine Bausteine ----------
function toast(msg, undo) {
  $('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  document.body.append(t);
  if (undo) t.querySelector('button').onclick = () => { undo(); t.remove(); };
  setTimeout(() => t.remove(), 6000);
}
function saveBlob(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const ib = (ic, label, attrs = '', cls = '') => `<button type="button" class="ibtn ${cls}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(ic)}</button>`;
const modeChip = (art) => { const m = MODES[art] || MODES.auto; return `<span class="mchip" style="--c:${m.color}">${icon(m.icon)}${esc(m.label)}</span>`; };
const fotoUrl = (name) => { const f = C.D.foto(name); return f ? `${f.src}-800.jpg` : ''; };
const thumb = (name, cls = 'th') => { const f = C.D.foto(name); return f ? `<span class="${cls}" style="background-image:url(${f.lqip || ''})"><img src="${f.src}-800.jpg" alt="" loading="lazy" class="ok"></span>` : `<span class="${cls} empty">${icon('lotus')}</span>`; };

// Bottom-Sheet (Handy) bzw. Dialog (PC)
function sheet({ titel, html, cls = '', onMount, eyebrow = '' }) {
  closeSheet();
  const el = document.createElement('div');
  el.className = `sheet ${cls}`; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', titel);
  el.innerHTML = `<div class="sheet-bg" data-sclose></div><div class="sheet-panel"><div class="sheet-grip" aria-hidden="true"></div><header class="sheet-head"><div>${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h2>${esc(titel)}</h2></div>${ib('schliessen', 'Schließen', 'data-sclose', 'ghost')}</header><div class="sheet-body">${html}</div></div>`;
  document.body.append(el);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => el.classList.add('in'));
  el.addEventListener('click', (e) => { if (e.target.closest('[data-sclose]')) closeSheet(); });
  const key = (e) => { if (e.key === 'Escape') closeSheet(); };
  document.addEventListener('keydown', key);
  el._key = key;
  onMount?.(el);
  setTimeout(() => el.querySelector('.sheet-body input, .sheet-body button, .sheet-head button')?.focus({ preventScroll: true }), 60);
  return el;
}
function closeSheet() {
  const el = $('.sheet'); if (!el) return;
  document.removeEventListener('keydown', el._key);
  el.classList.remove('in'); document.body.classList.remove('sheet-open');
  setTimeout(() => el.remove(), 260);
}

// ---------- Drag & Drop (Griff), mit Tastatur-Alternative ----------
function sortable(root, sel, opts) {
  // nur einmal je Ansicht anhängen; spätere Aufrufe tauschen nur die Einstellungen aus
  const first = !root.__sortOpts;
  root.__sortOpts = { sel, group: opts.group || (() => 'g'), onDrop: opts.onDrop };
  if (!first) return;
  root.addEventListener('pointerdown', (e) => {
    const { sel, group, onDrop } = root.__sortOpts;
    if (e.button > 0) return;
    const h = e.target.closest('.drag'); if (!h || !root.contains(h)) return;
    const item = h.closest('[data-sort]'); if (!item) return;
    const list = item.parentElement;
    e.preventDefault();
    const g = group(list);
    const r = item.getBoundingClientRect();
    const ghost = item.cloneNode(true);
    ghost.classList.add('drag-ghost'); ghost.style.width = `${r.width}px`; ghost.style.left = `${r.left}px`; ghost.style.top = `${r.top}px`;
    document.body.append(ghost);
    const ph = document.createElement(item.tagName); ph.className = 'drag-ph'; ph.style.height = `${r.height}px`;
    item.after(ph); item.classList.add('drag-src');
    const dy = e.clientY - r.top;
    let target = list, raf = 0, lastY = e.clientY;
    const lists = $$(sel, root).filter((l) => group(l) === g);
    const move = (ev) => {
      lastY = ev.clientY;
      ghost.style.top = `${ev.clientY - dy}px`;
      const over = lists.find((l) => { const b = l.getBoundingClientRect(); return ev.clientY >= b.top - 24 && ev.clientY <= b.bottom + 24 && ev.clientX >= b.left - 30 && ev.clientX <= b.right + 30; }) || target;
      target = over;
      const sibs = [...over.querySelectorAll(':scope > [data-sort]')].filter((x) => x !== item);
      const next = sibs.find((x) => { const b = x.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
      if (next) next.before(ph); else { const add = over.querySelector(':scope > .sort-end'); if (add) add.before(ph); else over.append(ph); }
    };
    const scroll = () => { const m = 80; if (lastY < m) window.scrollBy(0, -12); else if (lastY > innerHeight - m) window.scrollBy(0, 12); raf = requestAnimationFrame(scroll); };
    raf = requestAnimationFrame(scroll);
    const up = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      const idx = [...target.querySelectorAll(':scope > [data-sort], :scope > .drag-ph')].filter((x) => x !== item).indexOf(ph);
      ph.remove(); ghost.remove(); item.classList.remove('drag-src');
      onDrop(item, list, target, Math.max(0, idx));
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  });
  root.addEventListener('keydown', (e) => {
    const { onDrop } = root.__sortOpts;
    const h = e.target.closest('.drag'); if (!h) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const item = h.closest('[data-sort]'), list = item.parentElement;
    const sibs = [...list.querySelectorAll(':scope > [data-sort]')];
    const i = sibs.indexOf(item), j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= sibs.length) return;
    onDrop(item, list, list, j, true);
  });
}

// ======================================================================
// Ansichten
// ======================================================================
export function renderReise(view, parts) {
  const [, b, c] = parts;
  document.body.classList.remove('rp-split');
  if (!b) return viewListe(view);
  if (b === 'neu') return viewNeu(view, c);
  if (b === 'link') return viewImport(view, c);
  const p = laden(b);
  if (!p) { view.innerHTML = `<section class="section"><div class="wrap narrow"><h1>Nicht gefunden</h1><p>Diese Reiseplanung gibt es auf diesem Gerät nicht. <a href="#/reise">Zur Übersicht</a></p></div></section>`; return; }
  return viewEditor(view, p, c || 'tage');
}

// ---------- Übersicht ----------
function viewListe(view) {
  const rs = alleReisen();
  const alt = ['a', 'b', 'c'].filter((id) => { try { return !!localStorage.getItem(`vn27.plan.${id}`); } catch { return false; } });
  view.innerHTML = `<header class="rp-hero"><div class="wrap">
      <p class="eyebrow">Meine Reiseplanung</p><h1>Eure Reise, so wie ihr sie wollt</h1>
      <p class="lead">Wählt eine Route als Basis, legt die Richtung fest und passt dann alles an: wie lange ihr wo bleibt und was ihr an jedem Tag macht. Am Ende nehmt ihr alles als PDF oder Word-Datei mit.</p>
      <div class="btns"><a class="btn btn-red btn-big" href="#/reise/neu">${icon('plus')}Neue Reiseplanung beginnen</a><button class="btn btn-ghost btn-big" data-hilfe="start">${icon('info')}So geht's</button></div>
    </div></header>
    <section class="section" style="padding-top:34px"><div class="wrap">
      ${rs.length ? `<div class="section-head"><p class="eyebrow">Gespeichert auf diesem Gerät</p><h2>Weitermachen</h2></div>
        <div class="rp-list">${rs.map((p) => {
          const R = L.berechne(C.K, p, C.V);
          const orte = R.stationen.map((s) => s.o?.name).filter(Boolean);
          const foto = R.stationen.map((s) => s.o?.foto).find((f) => C.D.foto(f));
          return `<article class="rp-card"><a class="rp-card-main" href="#/reise/${esc(p.id)}">${thumb(foto, 'rp-card-img')}<div><p class="eyebrow">${esc(basisLabel(p.basis))}</p><h3>${esc(p.name)}</h3><p>${esc(orte.join(' → '))}</p><p class="muted small">${R.start ? `${esc(dLang(L.startDatum(p)))} · ` : ''}${nN(R.naechte)} · zuletzt geändert ${esc(new Date(p.geaendert).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))} Uhr</p></div><span class="btn btn-s">Weitermachen ${icon('pfeil')}</span></a>
            <div class="rp-card-acts"><button class="linklike" data-ren="${esc(p.id)}">Umbenennen</button><button class="linklike" data-dup="${esc(p.id)}">Kopie anlegen</button><button class="linklike danger" data-del="${esc(p.id)}">Löschen</button></div></article>`;
        }).join('')}</div>` : `<div class="rp-empty"><div class="ornament">${icon('route')}</div><p class="lead">Noch keine Reiseplanung auf diesem Gerät.</p><p>Fangt mit „Neue Reiseplanung beginnen“ an. Das dauert zwei Minuten, danach könnt ihr in Ruhe weiterplanen. Alles wird automatisch gespeichert.</p></div>`}
      ${alt.length ? `<p class="muted small" style="margin-top:28px">Euer älterer „Mein Plan“ ist auch noch da: ${alt.map((id) => `<a href="#/plan/${id}">Variante ${id.toUpperCase()}</a>`).join(', ')}.</p>` : ''}
      <div class="rp-how">${[['route', 'Route und Richtung wählen', 'Zum Beispiel Variante A, von Hanoi nach Đà Nẵng.'], ['kalender', 'Nächte und Tage anpassen', 'Mit Plus und Minus, Tauschen, Löschen und Hinzufügen.'], ['haken', 'Prüfen lassen', 'Der Baukasten zeigt Umwege, volle Tage und Wegezeiten.'], ['download', 'Mitnehmen', 'Als schönes PDF oder als Word-Datei mit Tabellen.']].map(([ic, t, x], i) => `<div><span class="hnum">${i + 1}</span>${icon(ic)}<b>${t}</b><span>${x}</span></div>`).join('')}</div>
    </div></section>`;
  view.onclick = (e) => {
    const h = e.target.closest('[data-hilfe]'); if (h) return hilfe(h.dataset.hilfe);
    const ren = e.target.closest('[data-ren]'), dup = e.target.closest('[data-dup]'), del = e.target.closest('[data-del]');
    if (ren) { const p = laden(ren.dataset.ren); const n = prompt('Neuer Name für die Reiseplanung:', p.name); if (n && n.trim()) { p.name = n.trim().slice(0, 80); speichern(p); viewListe(view); } }
    if (dup) { const p = laden(dup.dataset.dup); p.id = L.uid(); p.name = `${p.name} (Kopie)`; p.erstellt = new Date().toISOString(); speichern(p); viewListe(view); toast('Kopie angelegt'); }
    if (del) {
      const p = laden(del.dataset.del);
      if (confirm(`„${p.name}“ auf diesem Gerät löschen?`)) { localStorage.removeItem(PFX + p.id); viewListe(view); toast('Gelöscht', () => { speichern(p); viewListe(view); }); }
    }
  };
}

// ---------- Neue Reiseplanung (Assistent) ----------
function viewNeu(view, pre) {
  const W = { s: 0, v: null, r: 'vor', gebucht: false, start: '', offen: false, an: { flughafen: 'HAN', datum: '', zeit: '' }, ab: { flughafen: 'DAD', datum: '', zeit: '' }, name: 'Unsere Vietnamreise', eigen: false };
  if (pre && VAR(pre)) { const von = VAR(pre).umgedreht; W.v = von || pre; W.r = von ? 'rueck' : 'vor'; W.s = 1; }
  const vs = C.D.order.map((id) => VAR(id));
  const ap = Object.values(C.K.flug).sort((a, b) => b.international - a.international || a.name.localeCompare(b.name));
  const apOpts = (sel) => (ap.length ? ap : [{ id: 'HAN', name: 'Hanoi' }, { id: 'DAD', name: 'Đà Nẵng' }, { id: 'SGN', name: 'Saigon' }]).map((f) => `<option value="${esc(f.id)}"${f.id === sel ? ' selected' : ''}>${esc(f.name)}${f.international === false ? ' (nur Inland)' : ''}</option>`).join('');
  const ends = (v) => { const o = v.orte.filter((x) => x.naechte > 0 && !x.abstecher); return [o[0]?.name, o[o.length - 1]?.name]; };
  const steps = ['Route', 'Richtung', 'Flüge', 'Name'];
  const draw = () => {
    const v = W.v && VAR(W.v);
    let body = '';
    if (W.s === 0) {
      body = `<h2>Welche Route nehmt ihr als Basis?</h2><p class="muted">Ihr könnt danach alles anpassen: Richtung, Nächte und jeden einzelnen Tag.</p>
        <div class="wz-cards">${vs.map((x) => `<button type="button" class="wz-card${W.v === x.id ? ' on' : ''}" data-v="${x.id}">${thumb(C.D.foto(x.foto) ? x.foto : x.orte.find((o) => C.D.foto(o.foto))?.foto, 'wz-img')}<span class="wz-t"><small>Variante ${esc(x.buchstabe)}${x.id === 'a' ? ' · Hauptroute' : ''}</small><b>${esc(x.titel)}</b><span>${esc(x.untertitel)}</span></span><span class="wz-check">${icon('haken')}</span></button>`).join('')}</div>
        <p class="wz-alt"><button type="button" class="linklike" data-eigen>Lieber ganz ohne Vorlage anfangen (eigene Route)</button></p>`;
    } else if (W.s === 1) {
      const g = gegenrichtung(v.id);
      const [a, b] = ends(v);
      body = `<h2>In welche Richtung reist ihr?</h2><p class="muted">Variante ${esc(v.buchstabe)} geht von ${esc(a)} nach ${esc(b)}. Ihr könnt sie genauso gut andersherum machen${g ? '; die Tage sind für beide Richtungen ausgearbeitet' : ''}.</p>
        <div class="wz-dir">
          <button type="button" class="wz-opt${W.r === 'vor' ? ' on' : ''}" data-r="vor"><span class="wz-route"><b>${esc(a)}</b>${icon('pfeil')}<b>${esc(b)}</b></span><span>Wie vorgeschlagen</span></button>
          <button type="button" class="wz-opt${W.r === 'rueck' ? ' on' : ''}" data-r="rueck"><span class="wz-route"><b>${esc(b)}</b>${icon('pfeil')}<b>${esc(a)}</b></span><span>Richtung umdrehen</span></button>
        </div>`;
    } else if (W.s === 2) {
      const bv = VAR(W.r === 'rueck' && gegenrichtung(W.v) ? gegenrichtung(W.v) : W.v);
      if (!W.start && !W.offen && bv?.beispieltermin?.abflug) { const m = String(bv.beispieltermin.abflug).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m) W.start = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
      body = `<h2>Habt ihr schon Flüge?</h2><p class="muted">Dann rechnet die Planung mit euren echten Zeiten. Wenn nicht, ist das kein Problem: Ihr bekommt eine Flug-Empfehlung und könnt die Flüge später eintragen.</p>
        <div class="wz-dir">
          <button type="button" class="wz-opt${!W.gebucht ? ' on' : ''}" data-geb="0"><span class="wz-route"><b>Noch nicht</b></span><span>Erst einmal ohne Flüge weiter</span></button>
          <button type="button" class="wz-opt${W.gebucht ? ' on' : ''}" data-geb="1"><span class="wz-route"><b>Ja</b></span><span>Flüge eintragen</span></button>
        </div>
        ${W.gebucht ? `<div class="wz-form"><fieldset><legend>Ankunft in Vietnam</legend><label>Flughafen<select name="an_f">${apOpts(W.an.flughafen)}</select></label><label>Datum<input type="date" name="an_d" value="${esc(W.an.datum)}" min="2027-01-01" max="2028-12-31"></label><label>Uhrzeit <small>(Landung)</small><input type="time" name="an_z" value="${esc(W.an.zeit)}"></label></fieldset>
          <fieldset><legend>Rückflug</legend><label>Flughafen<select name="ab_f">${apOpts(W.ab.flughafen)}</select></label><label>Datum<input type="date" name="ab_d" value="${esc(W.ab.datum)}" min="2027-01-01" max="2028-12-31"></label><label>Uhrzeit <small>(Abflug)</small><input type="time" name="ab_z" value="${esc(W.ab.zeit)}"></label></fieldset><p class="wz-err" id="wz-err"></p></div>`
          : `<div class="wz-form"><label class="wz-wide">Ungefährer Abflug in Deutschland (am besten ein Samstag)<input type="date" name="start" value="${esc(W.start)}" ${W.offen ? 'disabled' : ''} min="2027-01-01" max="2028-12-31"></label><label class="chk"><input type="checkbox" name="offen"${W.offen ? ' checked' : ''}> Termin noch offen, ohne Datum planen</label></div>`}`;
    } else {
      body = `<h2>Wie soll eure Reiseplanung heißen?</h2><p class="muted">Der Name steht später auf dem PDF und in der Word-Datei.</p>
        <div class="wz-form"><label class="wz-wide">Name<input name="name" value="${esc(W.name)}" maxlength="80" autocomplete="off"></label></div>
        <div class="wz-sum"><b>Zusammengefasst</b><ul><li>${W.eigen ? 'Eigene Route ohne Vorlage' : `Basis: Variante ${esc(v.buchstabe)}, ${W.r === 'rueck' ? 'umgedreht' : 'wie vorgeschlagen'}`}</li><li>${W.gebucht ? `Flüge: an ${esc(W.an.flughafen)} ${esc(W.an.datum)}, zurück ${esc(W.ab.flughafen)} ${esc(W.ab.datum)}` : W.offen || !W.start ? 'Termin noch offen' : `Abflug ${esc(dLang(new Date(W.start + 'T00:00:00Z')))}`}</li></ul></div>`;
    }
    const sIdx = W.eigen ? [0, 2, 3] : [0, 1, 2, 3];
    view.innerHTML = `<section class="wz"><div class="wz-in">
      <div class="wz-top"><a href="#/reise" class="linklike">${icon('links')} Abbrechen</a><ol class="wz-steps" aria-label="Schritte">${sIdx.map((i, k) => `<li class="${i === W.s ? 'on' : i < W.s ? 'done' : ''}"><span>${k + 1}</span>${steps[i]}</li>`).join('')}</ol>${ib('info', 'Hilfe', 'data-hilfe="start"', 'ghost')}</div>
      <div class="wz-body">${body}</div>
      <div class="wz-nav">${W.s > 0 ? '<button type="button" class="btn btn-ghost" data-back>Zurück</button>' : '<span></span>'}<button type="button" class="btn${W.s === 3 ? ' btn-red' : ''}" data-next${W.s === 0 && !W.v ? ' disabled' : ''}>${W.s === 3 ? `${icon('haken')}Reiseplanung anlegen` : `Weiter ${icon('pfeil')}`}</button></div>
    </div></section>`;
  };
  const read = () => {
    const f = (n) => view.querySelector(`[name="${n}"]`);
    if (f('an_f')) { W.an = { flughafen: f('an_f').value, datum: f('an_d').value, zeit: f('an_z').value }; W.ab = { flughafen: f('ab_f').value, datum: f('ab_d').value, zeit: f('ab_z').value }; }
    if (f('start')) W.start = f('start').value;
    if (f('offen')) W.offen = f('offen').checked;
    if (f('name')) W.name = f('name').value.trim() || 'Unsere Vietnamreise';
  };
  const fertig = () => {
    let p = L.neueReise({ name: W.name });
    if (W.eigen) { p.basis = null; p.naechte = 13; }
    else {
      const id = W.r === 'rueck' ? gegenrichtung(W.v) : W.v;
      if (id && VAR(id)) L.ausVariante(C.K, VAR(id), p);
      else { L.ausVariante(C.K, VAR(W.v), p); umdrehenEinfach(p); }
    }
    p.start = W.offen ? null : (W.start || p.start || null);
    if (W.gebucht) p.flug = { gebucht: true, an: W.an, ab: W.ab };
    speichern(p); dauerhaft();
    location.hash = `#/reise/${p.id}/${W.eigen ? 'route' : 'tage'}`;
  };
  draw();
  view.onclick = (e) => {
    const t = e.target;
    if (t.closest('[data-hilfe]')) return hilfe('start');
    const vb = t.closest('[data-v]'); if (vb) { W.v = vb.dataset.v; W.eigen = false; draw(); return; }
    if (t.closest('[data-eigen]')) { W.eigen = true; W.v = null; W.s = 2; draw(); return; }
    const rb = t.closest('[data-r]'); if (rb) { W.r = rb.dataset.r; draw(); return; }
    const gb = t.closest('[data-geb]'); if (gb) { read(); W.gebucht = gb.dataset.geb === '1'; if (W.gebucht && !W.an.datum && W.start) { const s = new Date(W.start + 'T00:00:00Z'); W.an.datum = L.isoDate(new Date(s.getTime() + 864e5)); W.ab.datum = L.isoDate(new Date(s.getTime() + 14 * 864e5)); } const v = W.v && VAR(W.r === 'rueck' && gegenrichtung(W.v) ? gegenrichtung(W.v) : W.v); if (v && W.gebucht) { const p = L.ausVariante(C.K, v, L.neueReise({})); if (p.flugWunsch?.an) { W.an.flughafen = p.flugWunsch.an; W.ab.flughafen = p.flugWunsch.ab || p.flugWunsch.an; } } draw(); return; }
    if (t.closest('[data-back]')) { read(); W.s = W.eigen && W.s === 2 ? 0 : W.s - 1; if (W.s === 0) W.eigen = false; draw(); return; }
    if (t.closest('[data-next]')) {
      read();
      if (W.s === 2 && W.gebucht) {
        const err = $('#wz-err');
        if (!W.an.datum || !W.ab.datum) { err.textContent = 'Bitte beide Daten eintragen, oder „Noch nicht“ wählen.'; return; }
        if (W.ab.datum <= W.an.datum) { err.textContent = 'Der Rückflug muss nach der Ankunft liegen.'; return; }
      }
      if (W.s === 3) return fertig();
      W.s = W.s === 0 && W.eigen ? 2 : W.s + 1; draw(); window.scrollTo({ top: 0 });
    }
  };
  view.onchange = (e) => { if (e.target.name === 'offen') { read(); draw(); } };
}
function umdrehenEinfach(p) {
  // Ersatz, wenn es keine ausgearbeitete Gegenrichtung gibt: Stationen umdrehen, Tage je Ort mitnehmen
  const alt = p.stationen.map((s) => ({ ...s }));
  const tage = p.tage;
  p.stationen = alt.reverse().map((s) => ({ ...s, weiter: null }));
  const nt = {};
  for (const s of p.stationen) for (let j = 0; j < s.naechte; j++) { const d = tage[`${s.uid}:${j}`]; if (d) nt[`${s.uid}:${j}`] = j === 0 ? { ...d, items: d.items.filter((x) => !/zug|flug|bus|fahrt|weiter|abfahrt|ankunft/i.test(x.v?.titel || '')), angepasst: true } : d; }
  nt.abreise = { items: [], notiz: '' };
  p.tage = nt;
}

// ---------- Import über Link ----------
async function viewImport(view, data) {
  view.innerHTML = '<section class="section"><div class="wrap narrow"><p class="lead">Reiseplanung wird übernommen …</p></div></section>';
  try {
    const p = await decodeLink(data);
    if (!p || p.format !== 'vn27-reise') throw new Error();
    const exist = laden(p.id);
    if (exist && exist.geaendert > p.geaendert && !confirm('Auf diesem Gerät gibt es einen neueren Stand dieser Reiseplanung. Trotzdem mit dem Stand aus dem Link überschreiben?')) { location.hash = `#/reise/${p.id}`; return; }
    speichern(p); dauerhaft();
    history.replaceState(null, '', `#/reise/${p.id}/tage`);
    location.hash = `#/reise/${p.id}/tage`;
    toast('Reiseplanung auf diesem Gerät gespeichert');
  } catch { view.innerHTML = '<section class="section"><div class="wrap narrow"><h1>Das hat nicht geklappt</h1><p>Der Link ist unvollständig. Bitte den ganzen Link noch einmal kopieren, oder die Sicherungsdatei verwenden.</p><p><a class="btn" href="#/reise">Zur Übersicht</a></p></div></section>'; }
}
// Kompakt: unveränderte Programmpunkte der Vorlage nur als Verweis
function kompakt(p) {
  const q = JSON.parse(JSON.stringify(p));
  for (const [k, d] of Object.entries(q.tage || {})) {
    const src = d.quelle && VAR(d.quelle.v)?.tage.find((t) => t.nr === d.quelle.tag);
    d.items = A(d.items).map((it) => {
      if (it.v && src) { const i = src.programm.findIndex((x) => x.titel === it.v.titel && x.text === it.v.text); if (i >= 0) return { r: [d.quelle.v, d.quelle.tag, i], zeit: it.zeit !== src.programm[i].zeit ? it.zeit : undefined }; }
      if (it.v) { for (const v of Object.values(C.V)) for (const t of v.tage) { const i = t.programm.findIndex((x) => x.titel === it.v.titel && x.text === it.v.text); if (i >= 0) return { r: [v.id, t.nr, i], zeit: it.zeit !== t.programm[i].zeit ? it.zeit : undefined }; } }
      const { uid, ...rest } = it; return rest;
    });
    q.tage[k] = d;
  }
  return q;
}
function entpacken(q) {
  for (const d of Object.values(q.tage || {})) d.items = A(d.items).map((it) => {
    if (it.r) { const [vid, nr, i] = it.r; const pp = VAR(vid)?.tage.find((t) => t.nr === nr)?.programm[i]; if (!pp) return null; const x = L.vItem(pp); if (it.zeit !== undefined) x.zeit = it.zeit; return x; }
    return { uid: L.uid(), ...it };
  }).filter(Boolean);
  return q;
}
const b64u = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function encodeLink(p) {
  const raw = new TextEncoder().encode(JSON.stringify(kompakt(p)));
  if ('CompressionStream' in window) { const s = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw')); return `z${b64u(new Uint8Array(await new Response(s).arrayBuffer()))}`; }
  return `j${b64u(raw)}`;
}
async function decodeLink(s) {
  const kind = s[0], u = unb64u(s.slice(1));
  let txt;
  if (kind === 'z') { const st = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')); txt = await new Response(st).text(); } else txt = new TextDecoder().decode(u);
  return entpacken(JSON.parse(txt));
}

// ======================================================================
// Editor
// ======================================================================
const E = { p: null, R: null, tab: 'tage', undo: [], offen: new Set(), view: null, detail: null };
const TABS = [['route', 'Route und Nächte', 'route', 'Route'], ['tage', 'Tage planen', 'kalender', 'Tage'], ['pruefen', 'Prüfen', 'haken', 'Prüfen'], ['dokumente', 'PDF und Word', 'download', 'PDF/Word']];

function viewEditor(view, p, tab) {
  if (E.p?.id !== p.id) { E.undo = []; E.offen = new Set(); }
  E.p = p; E.tab = TABS.some((t) => t[0] === tab) ? tab : 'tage'; E.view = view;
  rechne();
  view.innerHTML = `<div class="rp">
    <header class="rp-head"><div class="wrap">
      <div class="rp-top"><a class="rp-back" href="#/reise">${icon('links')}<span class="bk-lang">Alle Reiseplanungen</span><span class="bk-kurz">Alle</span></a>
        <div class="rp-acts"><span class="rp-saved" id="rp-saved" aria-live="polite">${icon('haken')}<span>Gespeichert</span></span>${ib('links', 'Rückgängig', 'id="rp-undo" disabled', 'undo')}<button type="button" class="hbtn" data-hilfe="${E.tab}">${icon('info')}<span>Hilfe</span></button></div></div>
      <p class="eyebrow" id="rp-basis"></p>
      <h1 class="rp-name"><button type="button" class="rp-rename" title="Umbenennen">${esc(p.name)}<span class="pen" aria-hidden="true">✎</span></button></h1>
      <p class="rp-meta" id="rp-meta"></p>
      <nav class="rp-tabs" role="tablist">${TABS.map(([id, lab, ic, kurz]) => `<a role="tab" href="#/reise/${esc(p.id)}/${id}" data-tab="${id}" aria-selected="${id === E.tab}" aria-label="${lab}">${icon(ic)}<span class="bk-lang">${lab}</span><span class="bk-kurz">${kurz}</span><em class="badge" data-badge="${id}"></em></a>`).join('')}</nav>
    </div></header>
    <div class="wrap rp-body"><div class="rp-main" id="rp-main"></div><aside class="rp-side" id="rp-side"></aside></div>
    <div class="rp-dock" id="rp-dock"></div>
    <div class="rp-panel" id="rp-panel" aria-hidden="true"></div>
  </div>`;
  bindEditor(view);
  zeichne();
  exporteVorladen();
  if (!localStorage.getItem(HILFE_KEY)) { localStorage.setItem(HILFE_KEY, '1'); setTimeout(() => hilfe('erste'), 350); }
}
function rechne() { E.R = L.berechne(C.K, E.p, C.V); }
function zeichne(keepScroll = true) {
  const y = window.scrollY;
  const p = E.p, R = E.R;
  $('#rp-basis').textContent = `Meine Reiseplanung · ${basisLabel(p.basis)}`;
  $('.rp-rename').innerHTML = `${esc(p.name)}<span class="pen" aria-hidden="true">✎</span>`;
  const s0 = R.start ? R.tage[0]?.datum : null, s1 = R.start ? (R.tage[R.tage.length - 1]?.datum) : null;
  $('#rp-meta').innerHTML = `${s0 ? `${esc(d2(s0))} bis ${esc(d2(s1 ? new Date(s1.getTime() + 864e5) : s1))}${s1 ? `${s1.getUTCFullYear()}` : ''} · ` : '<span class="muted">Termin noch offen</span> · '}${nN(R.naechte)} · ${R.stationen.length} Orte · <button type="button" class="linklike" data-act="daten">${icon('kalender')}Reisedaten und Flüge</button>`;
  $$('.rp-tabs a').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.tab === E.tab)));
  const ach = R.pruefung.punkte.filter((x) => x.stufe === 'achtung').length;
  const bp = $('[data-badge="pruefen"]'); bp.textContent = ach ? String(ach) : ''; bp.hidden = !ach;
  $$('.hbtn').forEach((b) => { b.dataset.hilfe = E.tab; });
  $('#rp-undo').disabled = !E.undo.length;
  const main = $('#rp-main');
  main.innerHTML = E.tab === 'route' ? tabRoute() : E.tab === 'pruefen' ? tabPruefen() : E.tab === 'dokumente' ? tabDokumente() : tabTage();
  $('#rp-side').innerHTML = seite();
  $('#rp-dock').innerHTML = dock(); document.body.classList.add('rp-dock-on');
  main.querySelectorAll('img').forEach((i) => i.classList.add('ok'));
  if (keepScroll) window.scrollTo({ top: y, behavior: 'instant' });
}
let savedTimer;
function commit(fn, { undo = true, msg = '', undoToast = false } = {}) {
  const snap = JSON.stringify(E.p);
  fn(E.p);
  if (undo) { E.undo.push(snap); if (E.undo.length > 40) E.undo.shift(); }
  const ok = speichern(E.p);
  rechne(); zeichne();
  const s = $('#rp-saved');
  if (s) { s.classList.toggle('err', !ok); s.querySelector('span').textContent = ok ? 'Gespeichert' : 'Nicht gespeichert'; s.classList.remove('pulse'); void s.offsetWidth; s.classList.add('pulse'); }
  clearTimeout(savedTimer);
  if (!ok) toast('Speichern nicht möglich. Ist der private Modus an?');
  else if (msg) toast(msg, undoToast ? zurueck : null);
}
function zurueck() {
  const s = E.undo.pop(); if (!s) return;
  E.p = JSON.parse(s); speichern(E.p); rechne(); zeichne(); toast('Rückgängig gemacht');
}

// ---------- Seitenleiste & Dock ----------
function miniKarte(R, opts = {}) {
  const orte = R.stationen.filter((s) => s.o?.lat != null).map((s, i) => ({ id: s.ort, name: s.o.name, lat: s.o.lat, lng: s.o.lng, nr: i + 1 }));
  if (!orte.length) return '';
  const byUid = Object.fromEntries(R.stationen.map((s) => [s.ort, orte.find((o) => o.id === s.ort)]));
  const route = R.transfers.filter((t) => t.von && t.nach && byUid[t.von] && byUid[t.nach]).map((t) => ({ von: byUid[t.von], nach: byUid[t.nach], art: t.art }));
  // gleiche Orte zweimal: Nummern zusammenfassen
  const uniq = []; const seen = {};
  for (const o of orte) { if (seen[o.id]) { seen[o.id].name = seen[o.id].name; continue; } seen[o.id] = o; uniq.push(o); }
  return svgMap({ id: `rp${opts.uid || ''}`, orte: uniq, route }, { aspect: opts.aspect || 0.78, width: opts.width || 520, inset: false, fontScale: opts.fs || 1.35, pad: 0.7, uid: `rpm${opts.uid || ''}` });
}
function ring(wert, gross = false) {
  const r = gross ? 46 : 22, c = 2 * Math.PI * r, w = gross ? 9 : 5, s = (r + w) * 2;
  const col = wert >= 85 ? 'var(--jade-3)' : wert >= 72 ? 'var(--jade-2)' : wert >= 58 ? 'var(--gold)' : 'var(--lack)';
  return `<svg class="ring${gross ? ' big' : ''}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="var(--paper-2)" stroke-width="${w}"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(c * wert / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${s / 2} ${s / 2})"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-size="${gross ? 30 : 15}" font-family="Fraunces, Georgia, serif" fill="var(--ink)">${Math.round(wert)}</text></svg>`;
}
function naechteStand(R) {
  const d = R.sollNaechte - R.naechte;
  return d === 0 ? `<span class="nst ok">${icon('haken')}${R.naechte} von ${R.sollNaechte} Nächten verplant</span>` : `<span class="nst warn">${d > 0 ? `Noch ${nN(d)} frei` : `${nN(-d)} zu viel`} · ${R.naechte} von ${R.sollNaechte}</span>`;
}
function seite() {
  const R = E.R, g = R.pruefung.gesamt;
  return `<div class="side-card"><button type="button" class="btn btn-red btn-block" data-act="speichern">${icon('haken')}Speichern und später weitermachen</button><p class="side-note">Wird bei jeder Änderung automatisch auf diesem Gerät gespeichert.</p></div>
    <div class="side-card"><h3>Überblick</h3>${naechteStand(R)}<div class="side-map">${miniKarte(R, { uid: 's' })}</div>
      <ol class="side-st">${R.stationen.map((s, i) => `<li><span class="n">${i + 1}</span><b>${esc(s.o?.name)}</b><span>${nN(s.naechte)}${s.checkin ? ` · ${esc(d2(s.checkin))}` : ` · ab Tag ${s.ankunftTag}`}</span></li>`).join('')}</ol></div>
    <a class="side-card side-score" href="#/reise/${esc(E.p.id)}/pruefen">${ring(g.wert)}<div><small>Bewertung</small><b>${esc(g.wort)}</b><span>${R.pruefung.punkte.filter((x) => x.stufe !== 'gut').length ? `${R.pruefung.punkte.filter((x) => x.stufe === 'achtung').length} wichtige, ${R.pruefung.punkte.filter((x) => x.stufe === 'hinweis').length} kleine Hinweise` : 'Keine Hinweise'}</span></div></a>
    <div class="side-card"><h3>Mitnehmen</h3><div class="side-dl"><button type="button" class="btn btn-s" data-dl="pdf">${icon('buch')}Reisebuch als PDF</button><button type="button" class="btn btn-s btn-ghost" data-dl="word">${icon('download')}Word-Datei</button></div></div>`;
}
function dock() {
  const R = E.R;
  const d = R.sollNaechte - R.naechte;
  return `<button type="button" class="dock-sum" data-act="ueberblick"><span class="${d ? 'warn' : 'ok'}">${d ? (d > 0 ? `Noch ${nN(d)} frei` : `${nN(-d)} zu viel`) : `${R.naechte} Nächte`}</span><small>${esc(R.pruefung.gesamt.wort)} · Überblick</small></button><button type="button" class="btn btn-red" data-act="speichern">${icon('haken')}Speichern</button>`;
}

// ---------- Tab: Route ----------
function tabRoute() {
  const p = E.p, R = E.R, K = C.K;
  const f = R.flug, emp = f.empfehlung;
  const anT = R.transfers.find((t) => t.flughafen === 'an'), abT = R.transfers.find((t) => t.flughafen === 'ab');
  const g = p.basis && gegenrichtung(p.basis.v);
  let h = `<div class="tab-intro"><div><h2>Route und Nächte</h2><p class="muted">Zieht die Orte am Griff ${icon('inhalt', 'ic inl')} in eine andere Reihenfolge, ändert die Nächte mit − und +, und wählt bei jeder Strecke, wie ihr fahrt.</p></div>
    <div class="tab-tools">${p.basis ? `<button type="button" class="btn btn-s btn-ghost" data-act="umdrehen">${icon('route')}Richtung umdrehen</button>` : ''}<button type="button" class="btn btn-s btn-ghost" data-hilfe="route">${icon('info')}So geht's</button></div></div>
    <div class="rt-stand">${naechteStand(R)}</div>`;
  h += `<div class="rt-end">${icon('flug')}<div><small>Tag 1${R.tage[1]?.datum ? ` · ${esc(d2(R.tage[1].datum))}` : ''} · Ankunft</small><b>${f.gebucht ? `Landung in ${esc(K.flug[f.an.flughafen]?.name || f.an.flughafen)}${f.an.zeit ? ` um ${esc(f.an.zeit)} Uhr` : ''}` : emp ? `Flug nach ${esc(emp.anName)}` : 'Flug nach Vietnam'}</b>${anT ? `<span>Weiter nach ${esc(K.orte[anT.nach]?.name || R.stationen[0]?.o?.name)}: ${esc(L.stdText(anT.dauer_min))}${anT.art === 'flug' ? ' mit Inlandsflug' : ''}</span>` : ''}${!f.gebucht && emp ? `<span class="emp">${emp.art === 'gabel' ? 'Empfehlung Gabelflug' : 'Empfehlung'}: ${esc(emp.text)}</span>` : ''}</div><button type="button" class="linklike" data-act="daten">Ändern</button></div>`;
  h += '<ol class="rt-list" data-list="stationen">';
  R.stationen.forEach((s, i) => {
    const o = s.o || {};
    const warn = s.naechte < (o.min || 1) ? `<span class="rt-warn">Empfohlen: mind. ${nN(o.min)}</span>` : '';
    h += `<li class="rt-st" data-sort data-uid="${esc(s.uid)}" id="st-${esc(s.uid)}">
      <button type="button" class="drag" aria-label="${esc(o.name)} verschieben (Pfeiltasten)">${grip()}</button>
      ${thumb(o.foto, 'rt-img')}
      <div class="rt-t"><small>Station ${i + 1}${s.checkin ? ` · ${esc(d2(s.checkin))} bis ${esc(d2(s.checkout))}` : ` · Tag ${s.ankunftTag} bis ${s.abreiseTag}`}</small><b>${esc(o.name)}</b>${o.kurz ? `<span class="muted">${esc(o.kurz)}</span>` : ''}${warn}</div>
      <div class="step" role="group" aria-label="Nächte in ${esc(o.name)}">${ib('minus', 'Eine Nacht weniger', `data-n="-1" data-uid="${esc(s.uid)}"`)}<span><b>${s.naechte}</b>${s.naechte === 1 ? 'Nacht' : 'Nächte'}</span>${ib('plus', 'Eine Nacht mehr', `data-n="1" data-uid="${esc(s.uid)}"`)}</div>
      <div class="rt-acts">${ib('info', `Mehr zu ${o.name}`, `data-ort="${esc(s.ort)}"`)}${ib('muell', `${o.name} entfernen`, `data-del-st="${esc(s.uid)}"`)}</div>
    </li>`;
    const t = R.transfers.find((x) => x.stUid === s.uid);
    if (t) h += `<li class="rt-weg">${wegHtml(t, s.uid)}</li>`;
  });
  h += `<li class="sort-end"><button type="button" class="rt-add" data-act="ort-add">${icon('plus')}Ort hinzufügen</button></li></ol>`;
  if (R.stationen.length) h += `<div class="rt-end">${icon('flug')}<div><small>Tag ${R.naechte + 1}${R.tage[R.tage.length - 1]?.datum ? ` · ${esc(d2(R.tage[R.tage.length - 1].datum))}` : ''} · Abreise</small><b>${f.gebucht ? `Rückflug ab ${esc(K.flug[f.ab.flughafen]?.name || f.ab.flughafen)}${f.ab.zeit ? ` um ${esc(f.ab.zeit)} Uhr` : ''}` : emp ? `Rückflug ab ${esc(emp.abName)}` : 'Rückflug'}</b>${abT ? `<span>Von ${esc(R.stationen[R.stationen.length - 1].o?.name)} zum Flughafen: ${esc(L.stdText(abT.dauer_min))}${abT.art === 'flug' ? ' mit Inlandsflug' : ''}</span>` : ''}</div><button type="button" class="linklike" data-act="daten">Ändern</button></div>`;
  h += `<div class="rt-map"><h3>Eure Route auf der Karte</h3>${miniKarte(R, { uid: 'r', width: 760, aspect: 0.9, fs: 1.15 })}${R.stationen.length > 1 ? `<a class="btn btn-s btn-ghost" target="_blank" rel="noopener" href="${esc(gmapsDir(R.stationen.map((s) => s.o?.lat != null ? { lat: s.o.lat, lng: s.o.lng, gmaps: s.o.name } : s.o?.name)))}">${icon('pin')}Ganze Route in Google Maps</a>` : ''}</div>`;
  return h;
}
const grip = () => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';
function wegHtml(t, uid) {
  const opts = t.optionen || [];
  const open = E.offen.has(`w:${uid}`);
  const steps = t.schritte?.length ? t.schritte : null;
  return `<div class="weg${open ? ' open' : ''}"><div class="weg-line" aria-hidden="true"></div><div class="weg-in">
    <div class="weg-head">${modeChip(t.art)}<b>${esc(t.titel || MODES[t.art]?.label)}</b><span class="dur">${esc(L.stdText(t.dauer_min))}</span>${t.schoen ? '<span class="schoen">schöne Strecke</span>' : ''}<span class="muted small">Tag ${t.tag}${t.datum ? ` · ${esc(d2(t.datum))}` : ''}</span></div>
    ${opts.length > 1 ? `<label class="weg-wahl">Wie?<select data-weg="${esc(uid)}">${opts.map((o) => `<option value="${esc(o.id)}"${o.id === t.id ? ' selected' : ''}>${esc(`${MODES[o.art]?.label || ''}: ${o.titel || ''} · ${L.stdText(o.dauer_min)}${o.schoen ? ' · schön' : ''}`)}</option>`).join('')}</select></label>` : ''}
    <button type="button" class="linklike weg-more" data-toggle="w:${esc(uid)}" aria-expanded="${open}">${open ? 'Weniger' : 'Details und Buchen'}</button>
    ${open ? `<div class="weg-det">${t.umgekehrt && t.text ? `<p class="muted small">Die Beschreibung ist für die Gegenrichtung geschrieben („${esc(t.titel_orig)}“); Ablauf und Dauer gelten genauso.</p>` : ''}${t.text ? `<p>${inline(t.text)}</p>` : ''}${steps ? `<ol class="weg-steps">${steps.map((s) => `<li>${modeChip(s.art)} ${esc(C.K.orte[s.von]?.name || s.von)} → ${esc(C.K.orte[s.nach]?.name || s.nach)}: ${esc(s.titel || '')}, ${esc(L.stdText(s.dauer_min))}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">buchen/Info</a>` : ''}</li>`).join('')}</ol>` : ''}${t.buchen ? `<p><b>Buchen:</b> ${inline(t.buchen)}</p>` : ''}${t.url ? `<p><a class="lbtn" href="${esc(t.url)}" target="_blank" rel="noopener">Fahrplan und Buchung${icon('extern', 'ic ic-s')}</a></p>` : ''}${t.bitte_pruefen ? `<p class="pruef">Bitte prüfen: ${esc(t.bitte_pruefen)}</p>` : ''}${t.geschaetzt ? '<p class="pruef">Zeit aus der Entfernung geschätzt.</p>' : ''}</div>` : ''}
  </div></div>`;
}

// ---------- Tab: Tage ----------
function tabTage() {
  const R = E.R;
  const chips = R.stationen.map((s) => `<button type="button" class="chip" data-jump="${esc(s.uid)}">${esc(s.o?.name)}</button>`).join('');
  let h = `<div class="tab-intro"><div><h2>Tage planen</h2><p class="muted">Jeder Tag ist schon mit dem Vorschlag gefüllt. Tauscht ${icon('tauschen', 'ic inl')}, löscht ${icon('muell', 'ic inl')} oder fügt hinzu ${icon('plus', 'ic inl')}, ganz wie ihr mögt. Uhrzeiten könnt ihr eintragen, müsst ihr aber nicht.</p><p class="hl-legende"><span class="hl-star">${icon('stern')}</span><b>Höhepunkt:</b> Das ist an diesem Ort etwas Besonderes, das ihr nicht verpassen solltet.</p></div>
    <div class="tab-tools"><button type="button" class="btn btn-s btn-ghost" data-hilfe="tage">${icon('info')}So geht's</button></div></div>
    <div class="chips tg-jump">${chips}</div>`;
  const abflug = R.tage.find((t) => t.typ === 'abflug');
  if (abflug) h += `<div class="tg-abflug">${icon('flug')}<span><b>Tag 0${abflug.datum ? ` · ${esc(d2(abflug.datum))}` : ''}</b> Abflug in Deutschland, Nachtflug mit einem Umstieg</span></div>`;
  for (const st of R.stationen) {
    const tage = R.tage.filter((t) => t.stUid === st.uid && t.typ !== 'abreise');
    h += `<section class="tg-st" id="tg-${esc(st.uid)}"><header class="tg-st-head">${thumb(st.o?.foto, 'tg-st-img')}<div><small>${st.checkin ? `${esc(d2(st.checkin))} bis ${esc(d2(st.checkout))}` : `Tag ${st.ankunftTag} bis ${st.abreiseTag}`}</small><h3>${esc(st.o?.name)}</h3></div>
      <div class="step" role="group" aria-label="Nächte in ${esc(st.o?.name)}">${ib('minus', 'Eine Nacht weniger', `data-n="-1" data-uid="${esc(st.uid)}"`)}<span><b>${st.naechte}</b>${st.naechte === 1 ? 'Nacht' : 'Nächte'}</span>${ib('plus', 'Eine Nacht mehr', `data-n="1" data-uid="${esc(st.uid)}"`)}</div>
      ${ib('info', `Mehr zu ${st.o?.name}`, `data-ort="${esc(st.ort)}"`, 'ghost')}</header>
      <div class="tg-days">${tage.map((t) => tagHtml(t, st)).join('')}</div></section>`;
  }
  const ab = R.tage.find((t) => t.typ === 'abreise');
  if (ab) h += `<section class="tg-st"><div class="tg-days">${tagHtml(ab, R.stationen[R.stationen.length - 1])}</div></section>`;
  return h;
}
function zeitBar(t) {
  if (t.typ === 'abflug') return '';
  const frei = Math.max(t.frei_min, 1), pct = Math.min(100, (t.zeit_min / frei) * 100);
  const cls = t.zeit_min > t.frei_min + 45 ? 'over' : t.zeit_min > 540 ? 'full' : '';
  return `<div class="tbar ${cls}" title="${esc(`${L.stdText(t.zeit_min)} geplant, Zeit ca. ${L.stdText(t.frei_min)}`)}"><span style="width:${pct.toFixed(0)}%"></span></div><span class="tbar-t">${t.items.length ? `${esc(L.stdText(t.zeit_min))} geplant` : 'noch frei'}${t.typ !== 'voll' ? ` · Zeit ${esc(L.stdText(t.frei_min))}` : ''}</span>`;
}
function tagHtml(t, st) {
  const open = E.offen.has(`t:${t.key}`) || (!E.offen.size && t.nr <= 1);
  const typL = { ankunft: 'Ankunftstag', reise: 'Reisetag', voll: '', abreise: 'Abreisetag' }[t.typ];
  const tr = t.transfer;
  const vt = t.vtag;
  const vorschlagDa = (t.quelle && vt) || (C.K.vorschlaege[t.ort] || []).length;
  const istVorschlag = t.quelle && vt && !t.angepasst;
  return `<article class="tg${open ? ' open' : ''}${t.warnungen.some((w) => w.stufe === 'achtung') ? ' warn' : ''}" id="tag-${esc(t.key)}" data-key="${esc(t.key)}">
    <button type="button" class="tg-head" data-toggle="t:${esc(t.key)}" aria-expanded="${open}">
      <span class="tg-nr"><b>${t.nr}</b><small>${t.datum ? esc(d2(t.datum)) : 'Tag'}</small></span>
      <span class="tg-t">${typL ? `<small class="typ typ-${t.typ}">${typL}${tr && !tr.flughafen ? ` · ${esc(MODES[tr.art]?.label || '')} ${esc(L.stdText(tr.dauer_min))}` : ''}</small>` : ''}<b>${esc(t.titel)}</b>${t.items.some((x) => x.highlight) ? `<span class="tg-hl" title="Höhepunkte an diesem Tag">${icon('stern')}${t.items.filter((x) => x.highlight).length}</span>` : ''}${open ? '' : `<span class="tg-sum">${esc(t.items.map((x) => x.titel).slice(0, 4).join(' · ')) || 'Noch nichts geplant'}</span>`}</span>
      <span class="tg-bar">${zeitBar(t)}</span>${icon('pfeil', 'ic chev')}
    </button>
    ${open ? `<div class="tg-body">
      ${t.warnungen.length ? `<ul class="tg-warn">${t.warnungen.map((w) => `<li class="${w.stufe}">${esc(w.text)}</li>`).join('')}</ul>` : ''}
      ${tr ? `<div class="tg-tr">${modeChip(tr.art)}<span>${tr.flughafen === 'an' ? `Vom Flughafen ${esc(tr.apName || '')} nach ${esc(t.oname)}` : tr.flughafen === 'ab' ? `Zum Flughafen ${esc(tr.apName || '')}` : `${esc(C.K.orte[tr.von]?.name || E.R.stationen.find((s) => s.ort === tr.von)?.o?.name || '')} → ${esc(t.oname)}`}: <b>${esc(tr.titel || '')}</b>, ${esc(L.stdText(tr.dauer_min))}</span>${tr.url ? `<a href="${esc(tr.url)}" target="_blank" rel="noopener" class="linklike">Buchen${icon('extern', 'ic ic-s')}</a>` : ''}</div>` : ''}
      ${vt?.einleitung && istVorschlag ? `<p class="tg-lead">${esc(S(vt.einleitung).split(/(?<=[.!?])\s/).slice(0, 2).join(' '))} <button type="button" class="linklike" data-vtag="${esc(t.key)}">Ganzer Tag</button></p>` : ''}
      <ol class="tg-items" data-list="items" data-st="${esc(st?.uid || '')}" data-key="${esc(t.key)}">${t.items.map((it, i) => itemHtml(it, i, t)).join('')}
        <li class="sort-end tg-add"><button type="button" class="btn btn-s" data-add="${esc(t.key)}">${icon('plus')}Hinzufügen</button>${vorschlagDa && !istVorschlag ? `<button type="button" class="btn btn-s btn-ghost" data-vorschlag="${esc(t.key)}">${icon('stern')}Vorschlag übernehmen</button>` : ''}${t.items.length ? `<button type="button" class="linklike muted" data-leeren="${esc(t.key)}">Tag leeren</button>` : ''}</li></ol>
      <details class="tg-note"${t.notiz ? ' open' : ''}><summary>Notiz${t.notiz ? '' : ' hinzufügen'}</summary><textarea data-notiz="${esc(t.key)}" placeholder="Unterkunft, Reservierung, Ideen …" rows="2">${esc(t.notiz)}</textarea></details>
    </div>` : ''}
  </article>`;
}
function itemHtml(it, i, t) {
  const c = it.kategorie && CATS[it.kategorie];
  const open = E.offen.has(`i:${it.uid}`);
  const meta = [L.stdText(it.dauer_min), it.anfahrt_min ? `davon ${L.stdText(2 * it.anfahrt_min)} Anfahrt${it.wie ? ` (${it.wie})` : ''}` : '', it.akt && !it.akt.selbst ? 'mit Anbieter' : ''].filter(Boolean).join(' · ');
  return `<li class="it${open ? ' open' : ''}${it.fremd ? ' fremd' : ''}" data-sort data-uid="${esc(it.uid)}">
    <button type="button" class="drag" aria-label="${esc(it.titel)} verschieben (Pfeiltasten)">${grip()}</button>
    <input class="it-zeit" data-zeit="${esc(it.uid)}" value="${esc(it.zeit)}" placeholder="Zeit" aria-label="Uhrzeit für ${esc(it.titel)} (freiwillig)" maxlength="18">
    <div class="it-t"><button type="button" class="it-title" data-toggle="i:${esc(it.uid)}" aria-expanded="${open}">${c ? `<span class="dot" style="--c:${c.color}" title="${esc(c.label)}"></span>` : ''}${it.highlight ? `<span class="hl-star" title="Höhepunkt">${icon('stern')}</span>` : ''}<b>${esc(it.titel)}</b></button><small>${esc(meta)}${it.typ === 'eigen' ? ' · eigener Punkt' : ''}</small>
      ${open ? `<div class="it-more">${paras(it.text)}${it.tipp ? `<p class="tipp"><b>Tipp:</b> ${inline(it.tipp)}</p>` : ''}${it.ort ? `<p><a class="lbtn" href="${esc(gmapsSearch(it.ort))}" target="_blank" rel="noopener">${icon('pin')}${esc(it.ort.name || 'Google Maps')}</a></p>` : ''}${it.typ === 'eigen' ? `<p><button type="button" class="linklike" data-edit="${esc(it.uid)}">Bearbeiten</button></p>` : ''}</div>` : ''}</div>
    <div class="it-acts">${ib('info', `Mehr zu ${it.titel}`, `data-info="${esc(it.uid)}"`)}${ib('tauschen', `${it.titel} tauschen`, `data-swap="${esc(it.uid)}"`)}${ib('muell', `${it.titel} entfernen`, `data-rm="${esc(it.uid)}"`)}</div>
  </li>`;
}

// ---------- Tab: Prüfen ----------
function tabPruefen() {
  const R = E.R, P = R.pruefung;
  const gr = { achtung: 'Bitte ansehen', hinweis: 'Kleine Hinweise', gut: 'Das passt' };
  return `<div class="tab-intro"><div><h2>Prüfen und Bewertung</h2><p class="muted">Der Baukasten rechnet Wegezeiten, Nächte und Tagesprogramm nach und zeigt, wo es hakt. Mit den Knöpfen springt ihr direkt an die Stelle.</p></div><div class="tab-tools"><button type="button" class="btn btn-s btn-ghost" data-hilfe="pruefen">${icon('info')}So geht's</button></div></div>
    <div class="score">${ring(P.gesamt.wert, true)}<div><p class="eyebrow">Gesamteindruck</p><h3>${esc(P.gesamt.wort)}</h3><p>${esc(P.gesamt.text)}</p></div></div>
    <div class="noten">${P.noten.map((n) => `<div class="note"><div class="note-h"><b>${esc(n.label)}</b><span>${n.wert}</span></div><div class="meter"><span style="width:${n.wert}%" class="${n.wert >= 80 ? 'g' : n.wert >= 60 ? 'm' : 'b'}"></span></div><p>${esc(n.text)}</p></div>`).join('')}</div>
    ${['achtung', 'hinweis', 'gut'].map((s) => { const xs = P.punkte.filter((x) => x.stufe === s); return xs.length ? `<h3 class="pr-h pr-${s}">${gr[s]}</h3><ul class="pr-list">${xs.map((x, i) => `<li class="pr pr-${s}"><span class="pr-ic">${icon(s === 'gut' ? 'haken' : 'info')}</span><div><b>${esc(x.titel)}</b><p>${esc(x.text)}</p><div class="pr-acts">${x.aktion ? `<button type="button" class="btn btn-s" data-aktion="${P.punkte.indexOf(x)}">${esc(x.aktion.label || (x.aktion.typ === 'naechte' ? `Auf ${nN(x.aktion.wert)} setzen` : x.aktion.typ === 'zusammen' ? 'Zusammenlegen' : 'Beheben'))}</button>` : ''}${x.ziel ? `<button type="button" class="btn btn-s btn-ghost" data-ziel="${P.punkte.indexOf(x)}">Ansehen</button>` : ''}</div></div></li>`).join('')}</ul>` : ''; }).join('')}
    <h3 class="pr-h">Übersicht Unterkünfte</h3>${tabUnterk(R)}
    <h3 class="pr-h">Übersicht Transfers</h3>${tabTransfers(R)}
    <h3 class="pr-h">Was ihr vorab buchen solltet</h3><ul class="checks-list">${R.buchen.map((b, i) => { const k = `b:${slug(b.was)}`; const on = !!E.p.erledigt?.[k]; return `<li class="${on ? 'done' : ''}"><label><input type="checkbox" data-erledigt="${esc(k)}"${on ? ' checked' : ''}><span><b>${esc(b.was)}</b><small>${esc([b.wann, b.wo].filter(Boolean).join(' · '))}${b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener">Link</a>` : ''}</small></span></label></li>`; }).join('')}</ul>`;
}
function tabUnterk(R) {
  return `<div class="tblw"><table class="tbl"><thead><tr><th>Ort</th><th>Anreise</th><th>Abreise</th><th>Nächte</th><th>Schön wohnen</th></tr></thead><tbody>${R.stationen.map((s) => `<tr><td><b>${esc(s.o?.name)}</b></td><td>${s.checkin ? esc(d2(s.checkin)) : `Tag ${s.ankunftTag}`}</td><td>${s.checkout ? esc(d2(s.checkout)) : `Tag ${s.abreiseTag}`}</td><td>${s.naechte}</td><td class="small">${esc(S(s.o?.wohnen).slice(0, 220))}${S(s.o?.wohnen).length > 220 ? ' …' : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function tabTransfers(R) {
  return `<div class="tblw"><table class="tbl"><thead><tr><th>Tag</th><th>Strecke</th><th>Wie</th><th>Dauer</th><th>Buchen</th></tr></thead><tbody>${R.transfers.map((t) => `<tr><td>${t.tag}${t.datum ? `<br><small>${esc(d2(t.datum))}</small>` : ''}</td><td>${t.flughafen === 'an' ? `Flughafen ${esc(t.apName)} → ${esc(R.stationen[0]?.o?.name)}` : t.flughafen === 'ab' ? `${esc(R.stationen[R.stationen.length - 1]?.o?.name)} → Flughafen ${esc(t.apName)}` : `${esc(R.stationen.find((s) => s.ort === t.von)?.o?.name || t.von)} → ${esc(R.stationen.find((s) => s.ort === t.nach)?.o?.name || t.nach)}`}</td><td>${modeChip(t.art)}<br><small>${esc(t.titel || '')}</small></td><td>${esc(L.stdText(t.dauer_min))}</td><td class="small">${esc(S(t.buchen).slice(0, 140))}${t.url ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener">Link</a>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------- Tab: Dokumente ----------
function tabDokumente() {
  const docs = [
    ['pdf', 'buch', 'Reisebuch als PDF', 'Alles in einem, schön gestaltet wie die Routen-PDFs: Überblick mit Karte, jeder Tag mit Programm, Unterkünfte, Transfers und Buchungsliste. Zum Ausdrucken oder Mitnehmen aufs Handy.', 'PDF erstellen', true],
    ['word', 'download', 'Word: Gesamtplan', 'Die ganze Planung als bearbeitbare Word-Datei mit Tabellen: Unterkünfte, Transfers, Buchungen und alle Tage mit Stichpunkten.', 'Word herunterladen', true],
    ['w-unterk', 'kalender', 'Word: Unterkünfte', 'Welche Nächte ihr wo eine Unterkunft braucht, mit Spalte zum Eintragen, was ihr gebucht habt.', 'Herunterladen'],
    ['w-trans', 'zug', 'Word: Flüge und Transfers', 'Alle Flüge, Züge, Boote und Fahrten mit Dauer und Buchungslink.', 'Herunterladen'],
    ['w-buch', 'haken', 'Word: Buchungsplanung', 'Checkliste, was ihr wann buchen solltet.', 'Herunterladen'],
    ['w-tage', 'plan', 'Word: Tagesplan kompakt', 'Jeder Tag in Stichpunkten, gut zum Weiterschreiben.', 'Herunterladen'],
  ];
  return `<div class="tab-intro"><div><h2>PDF und Word</h2><p class="muted">Jede Datei zeigt den aktuellen Stand eurer Planung. Ändert ihr später etwas, ladet ihr sie einfach neu herunter.</p></div><div class="tab-tools"><button type="button" class="btn btn-s btn-ghost" data-hilfe="dokumente">${icon('info')}So geht's</button></div></div>
    <div class="docs">${docs.map(([id, ic, t, x, b, main]) => `<div class="doc${main ? ' main' : ''}"><span class="doc-ic">${icon(ic)}</span><div><b>${t}</b><p>${x}</p></div><button type="button" class="btn ${main ? '' : 'btn-ghost '}btn-s" data-dl="${id}">${icon('download')}${b}</button></div>`).join('')}</div>
    <h3 class="pr-h">Sichern und auf einem anderen Gerät weitermachen</h3>
    <div class="docs">
      <div class="doc"><span class="doc-ic">${icon('route')}</span><div><b>Link fürs andere Gerät</b><p>Kopiert einen Link mit eurem Stand. Schickt ihn euch selbst, zum Beispiel per Mail, und öffnet ihn am PC oder Tablet. Nach dem Anmelden ist die Planung dort.</p></div><button type="button" class="btn btn-s btn-ghost" data-act="link">${icon('extern')}Link kopieren</button></div>
      <div class="doc"><span class="doc-ic">${icon('download')}</span><div><b>Sicherungsdatei</b><p>Speichert die Planung als kleine Datei. Mit „Sicherung laden“ holt ihr sie auf jedem Gerät zurück.</p></div><div class="doc-btns"><button type="button" class="btn btn-s btn-ghost" data-act="json">Sicherung speichern</button><button type="button" class="btn btn-s btn-ghost" data-act="import">Sicherung laden</button><input type="file" id="rp-imp" accept="application/json,.json" hidden></div></div>
    </div>
    <p class="muted small">Heruntergeladene Dateien landen am PC im Ordner „Downloads“, am iPhone in der App „Dateien“ unter „Downloads“. Für das PDF öffnet sich ein neues Fenster; dort „Als PDF speichern“ antippen und im Druckfenster „Als PDF sichern“ wählen.</p>`;
}

// ======================================================================
// Ereignisse
// ======================================================================
function bindEditor(view) {
  const p = () => E.p;
  view.onclick = async (e) => {
    const t = e.target;
    const tabA = t.closest('[data-tab]'); if (tabA && tabA.closest('.rp-tabs')) return; // Router
    const hb = t.closest('[data-hilfe]'); if (hb) return hilfe(hb.dataset.hilfe);
    if (t.closest('.rp-rename')) { const n = prompt('Name der Reiseplanung:', p().name); if (n && n.trim()) commit((q) => { q.name = n.trim().slice(0, 80); }); return; }
    if (t.closest('#rp-undo')) return zurueck();
    const tog = t.closest('[data-toggle]');
    if (tog) { const k = tog.dataset.toggle; if (E.offen.has(k)) E.offen.delete(k); else { E.offen.add(k); if (!E.offen.has('__init')) E.offen.add('__init'); } if (k.startsWith('t:') && !E.offen.has(k) && !E.offen.size) E.offen.add('__init'); zeichne(); return; }
    const jump = t.closest('[data-jump]'); if (jump) { $(`#tg-${CSS.escape(jump.dataset.jump)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const nb = t.closest('[data-n]');
    if (nb) return naechte(nb.dataset.uid, +nb.dataset.n);
    const ort = t.closest('[data-ort]'); if (ort) return detailOrt(ort.dataset.ort);
    const delSt = t.closest('[data-del-st]');
    if (delSt) { const s = p().stationen.find((x) => x.uid === delSt.dataset.delSt); const name = E.R.stationen.find((x) => x.uid === s.uid)?.o?.name; commit((q) => { q.stationen = q.stationen.filter((x) => x.uid !== s.uid); }, { msg: `${name} entfernt`, undoToast: true }); return; }
    const vt = t.closest('[data-vtag]'); if (vt) return detailTag(vt.dataset.vtag);
    const info = t.closest('[data-info]'); if (info) return detailItem(info.dataset.info);
    const rm = t.closest('[data-rm]');
    if (rm) { const { key, it } = findItem(rm.dataset.rm); commit((q) => { const d = q.tage[key]; d.items = d.items.filter((x) => x.uid !== it.uid); d.angepasst = true; }, { msg: `„${titelVon(it)}“ entfernt`, undoToast: true }); return; }
    const sw = t.closest('[data-swap]'); if (sw) { const { key } = findItem(sw.dataset.swap); return picker(key, sw.dataset.swap); }
    const add = t.closest('[data-add]'); if (add) return picker(add.dataset.add, null);
    const vs = t.closest('[data-vorschlag]'); if (vs) return vorschlag(vs.dataset.vorschlag);
    const lee = t.closest('[data-leeren]'); if (lee) { commit((q) => { q.tage[lee.dataset.leeren] = { ...(q.tage[lee.dataset.leeren] || {}), items: [], angepasst: true }; }, { msg: 'Tag geleert', undoToast: true }); return; }
    const ed = t.closest('[data-edit]'); if (ed) return eigenForm(findItem(ed.dataset.edit).key, ed.dataset.edit);
    const ak = t.closest('[data-aktion]'); if (ak) return aktion(E.R.pruefung.punkte[+ak.dataset.aktion]);
    const zi = t.closest('[data-ziel]'); if (zi) return ziel(E.R.pruefung.punkte[+zi.dataset.ziel].ziel);
    const dl = t.closest('[data-dl]'); if (dl) return download(dl.dataset.dl, dl);
    const act = t.closest('[data-act]')?.dataset.act;
    if (act === 'daten') return datenForm();
    if (act === 'speichern') return speichernDialog();
    if (act === 'ueberblick') return sheet({ titel: 'Überblick', html: seite(), cls: 'side-sheet' });
    if (act === 'ort-add') return ortPicker();
    if (act === 'umdrehen') return umdrehen();
    if (act === 'link') return linkKopieren();
    if (act === 'json') { saveBlob(new TextEncoder().encode(JSON.stringify(p(), null, 1)), `Reiseplanung_${slug(p().name)}_Sicherung.json`, 'application/json'); toast('Sicherung wird gespeichert'); return; }
    if (act === 'import') return $('#rp-imp').click();
  };
  view.onchange = async (e) => {
    const t = e.target;
    if (t.dataset.weg) { commit((q) => { q.stationen.find((x) => x.uid === t.dataset.weg).weiter = t.value; }, { msg: 'Verkehrsmittel geändert' }); return; }
    if (t.dataset.zeit) { const { key } = findItem(t.dataset.zeit); commit((q) => { const it = q.tage[key].items.find((x) => x.uid === t.dataset.zeit); it.zeit = t.value.trim(); }); return; }
    if (t.dataset.erledigt) { commit((q) => { q.erledigt ||= {}; q.erledigt[t.dataset.erledigt] = t.checked; }, { undo: false }); return; }
    if (t.id === 'rp-imp') {
      const file = t.files[0]; if (!file) return;
      try { const j = JSON.parse(await file.text()); if (j.format !== 'vn27-reise') throw new Error(); if (laden(j.id) && !confirm('Diese Reiseplanung gibt es hier schon. Mit der Sicherung überschreiben?')) return; speichern(j); location.hash = `#/reise/${j.id}/tage`; toast('Sicherung geladen'); } catch { toast('Diese Datei ist keine Sicherung einer Reiseplanung.'); }
    }
  };
  let nt;
  view.oninput = (e) => {
    const t = e.target;
    if (t.dataset.notiz) { clearTimeout(nt); nt = setTimeout(() => { E.p.tage[t.dataset.notiz] ||= { items: [] }; E.p.tage[t.dataset.notiz].notiz = t.value; speichern(E.p); const s = $('#rp-saved'); s?.classList.remove('pulse'); void s?.offsetWidth; s?.classList.add('pulse'); }, 450); }
  };
  view.onkeydown = (e) => { if (e.target.dataset?.zeit && e.key === 'Enter') e.target.blur(); };
  sortable(view, '[data-list]', {
    group: (l) => (l.dataset.list === 'stationen' ? 'st' : `it:${l.dataset.st}`),
    onDrop: (item, from, to, idx, keyb) => {
      if (from.dataset.list === 'stationen') {
        const uid = item.dataset.uid;
        commit((q) => { const i = q.stationen.findIndex((x) => x.uid === uid); const [s] = q.stationen.splice(i, 1); q.stationen.splice(idx, 0, s); for (const x of q.stationen) x.weiter = x.weiter && q.stationen.indexOf(x) < q.stationen.length - 1 ? x.weiter : null; }, { msg: keyb ? '' : 'Reihenfolge geändert' });
        if (keyb) setTimeout(() => $(`#st-${CSS.escape(uid)} .drag`)?.focus(), 30);
        return;
      }
      const uid = item.dataset.uid, fk = from.dataset.key, tk = to.dataset.key;
      commit((q) => { const a = q.tage[fk], b = (q.tage[tk] ||= { items: [] }); const i = a.items.findIndex((x) => x.uid === uid); const [it] = a.items.splice(i, 1); b.items.splice(idx, 0, it); a.angepasst = true; b.angepasst = true; }, { msg: keyb ? '' : fk === tk ? 'Reihenfolge geändert' : 'Auf anderen Tag verschoben' });
      if (keyb) setTimeout(() => $(`[data-uid="${CSS.escape(uid)}"] .drag`)?.focus(), 30);
    },
  });
}
const titelVon = (it) => it.v?.titel || it.eigen?.titel || C.K.akt[it.akt]?.titel || 'Programmpunkt';
function findItem(uid) { for (const [key, d] of Object.entries(E.p.tage)) { const it = A(d.items).find((x) => x.uid === uid); if (it) return { key, it, d }; } return {}; }
function tagVon(key) { return E.R.tage.find((t) => t.key === key); }

function naechte(uid, delta) {
  const s = E.p.stationen.find((x) => x.uid === uid); if (!s) return;
  const name = E.R.stationen.find((x) => x.uid === uid)?.o?.name;
  if (delta < 0 && s.naechte <= 1) {
    if (confirm(`${name} ganz aus der Route nehmen?`)) commit((q) => { q.stationen = q.stationen.filter((x) => x.uid !== uid); }, { msg: `${name} entfernt`, undoToast: true });
    return;
  }
  if (delta > 0 && s.naechte >= 10) return toast('Mehr als zehn Nächte an einem Ort gehen hier nicht.');
  commit((q) => {
    const st = q.stationen.find((x) => x.uid === uid);
    if (delta > 0) { const key = `${uid}:${st.naechte}`; if (!q.tage[key]?.items?.length) q.tage[key] = { items: [], notiz: '' }; }
    st.naechte += delta;
  }, { msg: delta > 0 ? `${name}: eine Nacht mehr. Der neue Tag ist noch frei.` : `${name}: eine Nacht weniger`, undoToast: delta < 0 });
  if (delta > 0) { E.offen.add(`t:${uid}:${s.naechte - 1}`); E.offen.add('__init'); zeichne(); }
}
function vorschlag(key) {
  const t = tagVon(key);
  if (t.quelle && VAR(t.quelle.v)) { commit((q) => { q.tage[key] = { ...(q.tage[key] || {}), items: L.vorschlagItems(VAR(t.quelle.v), t.quelle.tag), angepasst: false }; }, { msg: 'Vorschlag übernommen', undoToast: true }); return; }
  const used = new Set(Object.values(E.p.tage).flatMap((d) => A(d.items).map((x) => x.akt)).filter(Boolean));
  const vs = (C.K.vorschlaege[t.ort] || []).find((v) => v.akt.some((a) => !used.has(a))) || (C.K.vorschlaege[t.ort] || [])[0];
  if (!vs) return picker(key, null);
  commit((q) => { q.tage[key] = { ...(q.tage[key] || {}), items: vs.akt.filter((a) => !used.has(a)).map((a) => ({ uid: L.uid(), akt: a, zeit: '' })), titel: vs.titel, angepasst: true }; }, { msg: `Vorschlag „${vs.titel}“ übernommen`, undoToast: true });
}

// ---------- Auswahl: Hinzufügen / Tauschen ----------
function picker(key, swapUid) {
  const t = tagVon(key); if (!t) return;
  const ortName = t.oname;
  const inPlan = new Set(E.R.tage.flatMap((x) => x.items.map((i) => i.titel)));
  const tagOf = (titel) => E.R.tage.find((x) => x.items.some((i) => i.titel === titel))?.nr;
  const cands = [];
  // 1. Vorschlag dieses Tages und andere Tage der Basis an diesem Ort
  const basis = E.p.basis && VAR(E.p.basis.v);
  const vtage = basis ? basis.tage.filter((x) => x.ort === t.ort || (t.quelle && x.nr === t.quelle.tag) || E.R.tage.find((y) => y.quelle?.tag === x.nr && y.quelle?.v === basis.id)?.ort === t.ort) : [];
  for (const vt of vtage) {
    vt.programm.forEach((pp, i) => cands.push({ id: `v:${vt.nr}:${i}`, gruppe: t.quelle?.tag === vt.nr ? 'Aus dem Vorschlag für diesen Tag' : `Aus der Route: ${vt.titel}`, titel: pp.titel, text: pp.text, kurz: S(pp.text).split(/(?<=[.!?])\s/)[0], dauer: L.dauerAusZeit(pp.zeit, pp.titel), zeit: pp.zeit, make: () => L.vItem(pp), ort: pp.ort }));
    vt.alternativen?.forEach((a, i) => cands.push({ id: `alt:${vt.nr}:${i}`, gruppe: 'Alternativen aus der Route', titel: a.titel || 'Alternative', text: a.text, kurz: S(a.text).split(/(?<=[.!?])\s/)[0], dauer: 120, make: () => ({ uid: L.uid(), zeit: '', v: { titel: a.titel || 'Alternative', text: a.text, tipp: '', ort: null }, dauer_min: 120 }) }));
  }
  // 2. Katalog
  for (const a of C.K.aktVon[t.ort] || []) cands.push({ id: `k:${a.id}`, gruppe: a.highlight ? `Höhepunkte in und um ${ortName}` : `Weitere Ideen in und um ${ortName}`, titel: a.titel, text: a.text, kurz: a.kurz, dauer: L.aktDauer(a, t.ort), akt: a, make: () => ({ uid: L.uid(), akt: a.id, zeit: '' }) });
  const uniq = []; const st = new Set();
  for (const c of cands) { const k = slug(c.titel); if (st.has(k)) continue; st.add(k); uniq.push(c); }
  const gruppen = [...new Set(uniq.map((c) => c.gruppe))];
  const swap = swapUid ? findItem(swapUid).it : null;
  const catChips = [...new Set(uniq.map((c) => c.akt?.kategorie).filter(Boolean))];
  const html = `<p class="muted">${swap ? `Ersetzt „${esc(titelVon(swap))}“ an ${esc(L.tagLabel(t))}.` : `Für ${esc(L.tagLabel(t))} in ${esc(ortName)}. Noch Zeit: ${esc(L.stdText(Math.max(0, t.frei_min - t.zeit_min)))}`}</p>
    <div class="pk-tools"><input type="search" class="pk-q" placeholder="Suchen …" aria-label="Suchen">${catChips.length > 1 ? `<div class="chips">${catChips.map((k) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="false"><span class="dot" style="--c:${CATS[k].color}"></span>${esc(CATS[k].label)}</button>`).join('')}</div>` : ''}</div>
    ${gruppen.map((g) => `<div class="pk-g" data-g><h4>${esc(g)}</h4><ul class="pk-list">${uniq.filter((c) => c.gruppe === g).map((c) => `<li class="pk" data-pk="${esc(c.id)}" data-cat="${c.akt?.kategorie || ''}" data-q="${esc(slug(`${c.titel} ${c.kurz}`))}">
      <div class="pk-t"><b>${c.akt?.highlight ? `<span class="hl-star">${icon('stern')}</span>` : ''}${esc(c.titel)}</b><span>${esc(S(c.kurz).slice(0, 160))}</span><small>${esc([L.stdText(c.dauer), c.akt?.tageszeit && c.akt.tageszeit !== 'flexibel' ? c.akt.tageszeit : '', c.zeit || '', c.akt && !c.akt.selbst ? 'mit Anbieter' : ''].filter(Boolean).join(' · '))}${inPlan.has(c.titel) ? ` · <em>schon an Tag ${tagOf(c.titel)}</em>` : ''}</small></div>
      <div class="pk-acts">${ib('info', `Mehr zu ${c.titel}`, `data-pkinfo="${esc(c.id)}"`)}<button type="button" class="btn btn-s" data-pkadd="${esc(c.id)}">${icon(swap ? 'tauschen' : 'plus')}${swap ? 'Tauschen' : 'Dazu'}</button></div></li>`).join('')}</ul></div>`).join('')}
    <div class="pk-g"><h4>Eigener Programmpunkt</h4><button type="button" class="btn btn-s btn-ghost" data-eigen>${icon('plus')}Selbst eintragen</button></div>`;
  sheet({ titel: swap ? 'Tauschen' : 'Hinzufügen', eyebrow: `${L.tagLabel(t)} · ${ortName}`, html, cls: 'pk-sheet', onMount: (el) => {
    const q = el.querySelector('.pk-q');
    const filt = () => { const s = slug(q.value); const cats = [...el.querySelectorAll('.chip[aria-pressed="true"]')].map((b) => b.dataset.cat); el.querySelectorAll('.pk').forEach((li) => { li.hidden = (s && !li.dataset.q.includes(s)) || (cats.length && !cats.includes(li.dataset.cat)); }); el.querySelectorAll('[data-g]').forEach((g) => { g.hidden = ![...g.querySelectorAll('.pk')].some((x) => !x.hidden); }); };
    q.oninput = filt;
    el.addEventListener('click', (e) => {
      const ch = e.target.closest('.chip[data-cat]'); if (ch) { ch.setAttribute('aria-pressed', String(ch.getAttribute('aria-pressed') !== 'true')); filt(); return; }
      const inf = e.target.closest('[data-pkinfo]'); if (inf) { const c = uniq.find((x) => x.id === inf.dataset.pkinfo); detailKandidat(c, t); return; }
      const ad = e.target.closest('[data-pkadd]');
      if (ad) {
        const c = uniq.find((x) => x.id === ad.dataset.pkadd);
        closeSheet(); closeDetail();
        commit((q2) => {
          const d = (q2.tage[key] ||= { items: [] });
          const neu = c.make();
          if (swap) { const i = d.items.findIndex((x) => x.uid === swap.uid); neu.zeit = d.items[i].zeit || neu.zeit; d.items.splice(i, 1, neu); } else d.items.push(neu);
          d.angepasst = true;
        }, { msg: swap ? `Getauscht gegen „${c.titel}“` : `„${c.titel}“ hinzugefügt`, undoToast: true });
        return;
      }
      if (e.target.closest('[data-eigen]')) { closeSheet(); setTimeout(() => eigenForm(key, swapUid), 280); }
    });
  } });
}
function eigenForm(key, uid) {
  const t = tagVon(key);
  const it = uid ? findItem(uid).it : null;
  const isEigen = it?.eigen;
  const v = isEigen ? it.eigen : { titel: '', text: '', dauer_min: 90 };
  sheet({ titel: isEigen ? 'Programmpunkt bearbeiten' : 'Eigener Programmpunkt', eyebrow: L.tagLabel(t), html: `<form class="ef"><label>Was?<input name="titel" required maxlength="90" value="${esc(v.titel)}" placeholder="z. B. Kochkurs oder Massage"></label><label>Uhrzeit <small>(freiwillig)</small><input name="zeit" maxlength="18" value="${esc(it?.zeit || '')}" placeholder="z. B. 15:00 oder Nachmittag"></label><label>Wie lange ungefähr?<select name="dauer">${[30, 60, 90, 120, 180, 240, 360, 480].map((m) => `<option value="${m}"${+v.dauer_min === m ? ' selected' : ''}>${L.stdText(m)}</option>`).join('')}</select></label><label>Notiz <small>(freiwillig)</small><textarea name="text" rows="3">${esc(v.text)}</textarea></label><div class="btns"><button class="btn">${icon('haken')}Speichern</button><button type="button" class="btn btn-ghost" data-sclose>Abbrechen</button></div></form>`, onMount: (el) => {
    el.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); const f = e.target;
      const neu = { uid: isEigen ? it.uid : L.uid(), zeit: f.zeit.value.trim(), eigen: { titel: f.titel.value.trim(), text: f.text.value.trim(), dauer_min: +f.dauer.value } };
      closeSheet();
      commit((q) => { const d = (q.tage[key] ||= { items: [] }); const i = uid ? d.items.findIndex((x) => x.uid === uid) : -1; if (i >= 0) d.items.splice(i, 1, neu); else d.items.push(neu); d.angepasst = true; }, { msg: 'Gespeichert' });
    };
  } });
}

// ---------- Orte hinzufügen ----------
function alleOrte() {
  const m = new Map();
  for (const o of C.K.ortListe) m.set(o.id, L.ortDaten(C.K, C.V, o.id, E.p.basis?.v));
  for (const v of Object.values(C.V)) for (const o of v.orte) if (!m.has(o.id) && o.naechte > 0 && o.lat != null) m.set(o.id, L.ortDaten(C.K, C.V, o.id, v.id));
  return [...m.values()].sort((a, b) => b.lat - a.lat);
}
function ortPicker() {
  const imPlan = new Set(E.p.stationen.map((s) => s.ort));
  const os = alleOrte();
  const reg = (o) => o.region || (o.lat > 19 ? 'Norden' : o.lat > 12 ? 'Mitte' : 'Süden');
  const html = `<p class="muted">Der Ort wird dort eingefügt, wo er am besten in die Route passt. Verschieben könnt ihr ihn danach am Griff.</p>${['Norden', 'Mitte', 'Süden'].map((r) => { const xs = os.filter((o) => reg(o) === r); return xs.length ? `<div class="pk-g"><h4>${r}</h4><ul class="pk-list">${xs.map((o) => `<li class="pk pk-ort">${thumb(o.foto, 'pk-img')}<div class="pk-t"><b>${esc(o.name)}</b><span>${esc(o.kurz || S(o.text).split(/(?<=[.!?])\s/)[0])}</span><small>ideal ${nN(o.ideal || 2)}${imPlan.has(o.id) ? ' · <em>schon in der Route</em>' : ''}</small></div><div class="pk-acts">${ib('info', `Mehr zu ${o.name}`, `data-oinfo="${esc(o.id)}"`)}<button type="button" class="btn btn-s" data-oadd="${esc(o.id)}">${icon('plus')}Dazu</button></div></li>`).join('')}</ul></div>` : ''; }).join('')}`;
  sheet({ titel: 'Ort hinzufügen', html, cls: 'pk-sheet', onMount: (el) => el.addEventListener('click', (e) => {
    const inf = e.target.closest('[data-oinfo]'); if (inf) return detailOrt(inf.dataset.oinfo);
    const ad = e.target.closest('[data-oadd]');
    if (ad) {
      const o = os.find((x) => x.id === ad.dataset.oadd);
      const pos = L.bestePosition(C.K, E.p, o.id);
      closeSheet(); closeDetail();
      const uid = L.uid();
      commit((q) => { q.stationen.splice(pos, 0, { uid, ort: o.id, naechte: o.ideal || 2, weiter: null }); }, { msg: `${o.name} eingefügt, ${nN(o.ideal || 2)}`, undoToast: true });
      setTimeout(() => $(`#st-${CSS.escape(uid)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    }
  }) });
}

// ---------- Detail (Split am PC, Sheet am Handy) ----------
const split = () => window.matchMedia('(min-width: 1100px)').matches;
function detail(titel, eyebrow, html) {
  if (!split() || document.body.classList.contains('sheet-open')) { sheet({ titel, eyebrow, html, cls: 'det-sheet' }); return; }
  const pn = $('#rp-panel'); if (!pn) { sheet({ titel, eyebrow, html, cls: 'det-sheet' }); return; }
  pn.innerHTML = `<header class="sheet-head"><div>${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h2>${esc(titel)}</h2></div>${ib('schliessen', 'Schließen', 'data-pclose', 'ghost')}</header><div class="sheet-body">${html}</div>`;
  pn.setAttribute('aria-hidden', 'false'); pn.scrollTop = 0;
  document.body.classList.add('rp-split');
  pn.onclick = (e) => { if (e.target.closest('[data-pclose]')) closeDetail(); };
  pn.querySelector('[data-pclose]').focus({ preventScroll: true });
}
function closeDetail() { const pn = $('#rp-panel'); if (pn) { pn.setAttribute('aria-hidden', 'true'); pn.innerHTML = ''; } document.body.classList.remove('rp-split'); }
function fotoBlock(name) { const f = C.D.foto(name); return f ? `<figure class="det-img"><img src="${f.src}-800.jpg" alt="${esc(f.caption || '')}" class="ok">${f.caption ? `<figcaption>${esc(f.caption)}</figcaption>` : ''}</figure>` : ''; }
function detailOrt(id) {
  const o = L.ortDaten(C.K, C.V, id, E.p?.basis?.v);
  const akts = (C.K.aktVon[id] || []).slice(0, 14);
  detail(o.name, `Ort${o.region ? ` · ${o.region}` : ''}`, `${fotoBlock(o.foto)}${paras(o.text)}${o.wohnen ? `<p class="wohnen"><b>Schön wohnen:</b> ${inline(o.wohnen)}</p>` : ''}${(() => { const hs = (C.K.aktVon[o.id] || []).filter((a) => a.highlight).slice(0, 8); return hs.length ? `<h3 class="det-h">Höhepunkte in und um ${esc(o.name)}</h3><ul class="det-list">${hs.map((a) => `<li><b><span class="hl-star">${icon('stern')}</span>${esc(a.titel)}</b>${a.kurz ? `<span>${esc(a.kurz)}</span>` : ''}</li>`).join('')}</ul>` : ''; })()}<p class="muted small">Empfohlen: ${nN(o.min || 1)} bis ${nN(o.max || 4)}, ideal ${nN(o.ideal || 2)}.</p>${akts.length ? `<h4>Was man hier machen kann</h4><ul class="det-list">${akts.map((a) => `<li><b>${a.highlight ? `<span class="hl-star">${icon('stern')}</span>` : ''}${esc(a.titel)}</b><span>${esc(a.kurz)}</span><small>${esc(L.stdText(L.aktDauer(a, id)))}</small></li>`).join('')}</ul>` : ''}${o.lat != null ? `<p><a class="lbtn" href="${esc(gmapsSearch({ lat: o.lat, lng: o.lng, gmaps: o.name }))}" target="_blank" rel="noopener">${icon('pin')}${esc(o.name)} in Google Maps</a></p>` : ''}`);
}
function aktHtml(a, ort) {
  const x = L.aktAb(a, ort);
  return `${fotoBlock(a.foto)}<div class="det-meta">${a.kategorie ? `<span class="mchip" style="--c:${CATS[a.kategorie].color}">${icon(CATS[a.kategorie].icon)}${esc(CATS[a.kategorie].label)}</span>` : ''}<span>${esc(L.stdText(L.aktDauer(a, ort)))} insgesamt</span>${x?.anfahrt_min ? `<span>Anfahrt ${esc(L.stdText(x.anfahrt_min))}${x.wie ? `, ${esc(x.wie)}` : ''}</span>` : ''}${a.tageszeit && a.tageszeit !== 'flexibel' ? `<span>am besten ${esc(a.tageszeit)}</span>` : ''}</div>${paras(a.text)}${a.tipp ? `<p class="tipp"><b>Tipp:</b> ${inline(a.tipp)}</p>` : ''}${!a.selbst && a.wie_organisieren ? `<div class="box-note"><b>So organisiert ihr es:</b> ${inline(a.wie_organisieren)}</div>` : ''}${a.geschlossen.length ? `<p class="pruef">Geschlossen: ${esc(a.geschlossen.join(', '))}</p>` : ''}${a.bitte_pruefen ? `<p class="pruef">Bitte prüfen: ${esc(a.bitte_pruefen)}</p>` : ''}${a.gmaps || a.lat != null ? `<p><a class="lbtn" href="${esc(gmapsSearch(a))}" target="_blank" rel="noopener">${icon('pin')}In Google Maps öffnen</a></p>` : ''}`;
}
function detailItem(uid) {
  const { key } = findItem(uid); const t = tagVon(key); const it = t?.items.find((x) => x.uid === uid); if (!it) return;
  if (it.akt) return detail(it.titel, `${L.tagLabel(t)} · ${t.oname}`, aktHtml(it.akt, t.ort));
  const vt = t.vtag;
  detail(it.titel, `${L.tagLabel(t)} · ${t.oname}`, `${it.zeit ? `<p class="det-zeit">${icon('kalender')}${esc(it.zeit)}</p>` : ''}${paras(it.text) || '<p class="muted">Keine weiteren Angaben.</p>'}${it.tipp ? `<p class="tipp"><b>Tipp:</b> ${inline(it.tipp)}</p>` : ''}${it.ort ? `<p><a class="lbtn" href="${esc(gmapsSearch(it.ort))}" target="_blank" rel="noopener">${icon('pin')}${esc(it.ort.name || 'Google Maps')}</a></p>` : ''}${vt ? `<p><button type="button" class="linklike" data-vtag="${esc(key)}">Den ganzen Tag „${esc(vt.titel)}“ lesen</button></p>` : ''}`);
  $('#rp-panel')?.addEventListener('click', (e) => { const b = e.target.closest('[data-vtag]'); if (b) detailTag(b.dataset.vtag); }, { once: true });
}
function detailKandidat(c, t) {
  if (c.akt) return detail(c.titel, t.oname, aktHtml(c.akt, t.ort));
  detail(c.titel, `${c.gruppe}`, `${c.zeit ? `<p class="det-zeit">${icon('kalender')}${esc(c.zeit)}</p>` : ''}${paras(c.text)}${c.ort ? `<p><a class="lbtn" href="${esc(gmapsSearch(c.ort))}" target="_blank" rel="noopener">${icon('pin')}${esc(c.ort.name || 'Google Maps')}</a></p>` : ''}`);
}
function detailTag(key) {
  const t = tagVon(key); const vt = t?.vtag; if (!vt) return;
  const bv = VAR(t.quelle.v);
  detail(vt.titel, `${L.tagLabel(t)} · ${t.oname} · Vorschlag`, `${fotoBlock(vt.foto)}${paras(vt.einleitung)}<ol class="det-tl">${vt.programm.map((x) => `<li><span class="z">${esc(x.zeit)}</span><div><b>${esc(x.titel)}</b>${paras(x.text)}${x.tipp ? `<p class="tipp"><b>Tipp:</b> ${inline(x.tipp)}</p>` : ''}</div></li>`).join('')}</ol>${vt.alternativen?.length ? `<h4>Oder so</h4>${vt.alternativen.map((a) => `<p>${a.titel ? `<b>${esc(a.titel)}.</b> ` : ''}${inline(a.text)}</p>`).join('')}` : ''}${vt.essen?.length ? `<h4>Essen und Trinken</h4>${vt.essen.map((e) => `<p><a href="${esc(gmapsSearch(e))}" target="_blank" rel="noopener"><b>${esc(e.name)}</b></a>${e.was ? ` · ${inline(e.was)}` : ''}</p>`).join('')}` : ''}${vt.gut_zu_wissen?.length ? `<h4>Gut zu wissen</h4><ul>${vt.gut_zu_wissen.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>` : ''}<p><a class="lbtn" href="#/r/${esc(bv.id)}/tag-${vt.nr}">Im Reisebuch öffnen</a></p>`);
}

// ---------- Prüf-Aktionen ----------
function aktion(x) {
  const a = x?.aktion; if (!a) return;
  if (a.typ === 'naechte') { const s = E.p.stationen.find((y) => y.uid === a.uid); const d = a.wert - s.naechte; if (d > 0) { commit((q) => { const st = q.stationen.find((y) => y.uid === a.uid); for (let i = 0; i < d; i++) { q.tage[`${a.uid}:${st.naechte}`] ||= { items: [] }; st.naechte++; } }, { msg: 'Nächte angepasst', undoToast: true }); } return; }
  if (a.typ === 'reihenfolge') { commit((q) => { const m = Object.fromEntries(q.stationen.map((s) => [s.uid, s])); q.stationen = a.order.map((u) => ({ ...m[u], weiter: null })); }, { msg: 'Neue Reihenfolge übernommen', undoToast: true }); return; }
  if (a.typ === 'zusammen') { commit((q) => { const i = q.stationen.findIndex((s) => s.uid === a.uid); const prev = q.stationen[i - 1], cur = q.stationen[i]; for (let j = 0; j < cur.naechte; j++) { q.tage[`${prev.uid}:${prev.naechte + j}`] = q.tage[`${cur.uid}:${j}`] || { items: [] }; } prev.naechte += cur.naechte; q.stationen.splice(i, 1); }, { msg: 'Zusammengelegt', undoToast: true }); return; }
  if (a.typ === 'fuellen') { commit((q) => { for (const t of E.R.tage.filter((y) => y.typ === 'voll' && !y.items.length)) { const used = new Set(Object.values(q.tage).flatMap((d) => A(d.items).map((z) => z.akt)).filter(Boolean)); const vs = (C.K.vorschlaege[t.ort] || []).find((v) => v.akt.some((k) => !used.has(k))); if (vs) q.tage[t.key] = { ...(q.tage[t.key] || {}), items: vs.akt.filter((k) => !used.has(k)).map((k) => ({ uid: L.uid(), akt: k, zeit: '' })), titel: vs.titel, angepasst: true }; } }, { msg: 'Freie Tage gefüllt', undoToast: true }); }
}
function ziel(z) {
  if (!z) return;
  const go = () => { if (z.key) { E.offen.add(`t:${z.key}`); E.offen.add('__init'); zeichne(); setTimeout(() => $(`#tag-${CSS.escape(z.key)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40); } else if (z.uid) setTimeout(() => $(`#st-${CSS.escape(z.uid)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 40); };
  const tab = z.ansicht === 'tage' ? 'tage' : 'route';
  if (E.tab !== tab) { location.hash = `#/reise/${E.p.id}/${tab}`; setTimeout(go, 120); } else go();
}

// ---------- Richtung umdrehen ----------
function umdrehen() {
  const g = gegenrichtung(E.p.basis?.v);
  const txt = g ? `Die Route wird umgedreht, und die Tage werden aus der ausgearbeiteten Gegenrichtung (${basisLabel({ v: g })}) neu übernommen. Eure Änderungen an Tagen und Nächten werden dabei ersetzt; mit „Rückgängig“ kommt ihr zurück.` : 'Die Reihenfolge der Orte wird umgedreht. Die Tage an jedem Ort bleiben, Reisetage solltet ihr danach kurz ansehen.';
  if (!confirm(txt)) return;
  commit((q) => {
    if (g && VAR(g)) { const neu = L.ausVariante(C.K, VAR(g), L.neueReise({})); q.stationen = neu.stationen; q.tage = neu.tage; q.basis = neu.basis; q.flugWunsch = neu.flugWunsch; if (!q.flug?.gebucht) q.start = neu.start || q.start; }
    else umdrehenEinfach(q);
  }, { msg: 'Richtung umgedreht', undoToast: true });
}

// ---------- Reisedaten & Flüge ----------
function datenForm() {
  const p = E.p, f = p.flug || { gebucht: false, an: {}, ab: {} };
  const ap = Object.values(C.K.flug).sort((a, b) => b.international - a.international || a.name.localeCompare(b.name));
  const list = ap.length ? ap : [{ id: 'HAN', name: 'Hanoi' }, { id: 'DAD', name: 'Đà Nẵng' }, { id: 'SGN', name: 'Saigon' }];
  const opts = (sel) => list.map((x) => `<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  const emp = E.R.flug.empfehlung;
  sheet({ titel: 'Reisedaten und Flüge', html: `<form class="ef">
    <div class="seg" role="radiogroup"><label><input type="radio" name="geb" value="0"${!f.gebucht ? ' checked' : ''}><span>Noch keine Flüge</span></label><label><input type="radio" name="geb" value="1"${f.gebucht ? ' checked' : ''}><span>Flüge eintragen</span></label></div>
    <div data-ohne${f.gebucht ? ' hidden' : ''}><label>Abflug in Deutschland (Tag 0)<input type="date" name="start" value="${esc(p.start || '')}"></label><label>Nächte im Land<input type="number" name="naechte" min="3" max="40" value="${esc(String(p.naechte || E.R.naechte || 13))}"></label><p class="muted small">Leer lassen, wenn der Termin noch offen ist.${emp ? ` Empfehlung: ${esc(emp.text)}` : ''}</p></div>
    <div data-mit${f.gebucht ? '' : ' hidden'}><fieldset><legend>Ankunft in Vietnam</legend><label>Flughafen<select name="an_f">${opts(f.an?.flughafen || emp?.an)}</select></label><label>Datum<input type="date" name="an_d" value="${esc(f.an?.datum || '')}"></label><label>Uhrzeit<input type="time" name="an_z" value="${esc(f.an?.zeit || '')}"></label></fieldset>
      <fieldset><legend>Rückflug</legend><label>Flughafen<select name="ab_f">${opts(f.ab?.flughafen || emp?.ab)}</select></label><label>Datum<input type="date" name="ab_d" value="${esc(f.ab?.datum || '')}"></label><label>Uhrzeit<input type="time" name="ab_z" value="${esc(f.ab?.zeit || '')}"></label></fieldset></div>
    <p class="wz-err" data-err></p><div class="btns"><button class="btn">${icon('haken')}Übernehmen</button><button type="button" class="btn btn-ghost" data-sclose>Abbrechen</button></div></form>`, onMount: (el) => {
    const fm = el.querySelector('form');
    fm.onchange = (e) => { if (e.target.name === 'geb') { el.querySelector('[data-ohne]').hidden = e.target.value === '1'; el.querySelector('[data-mit]').hidden = e.target.value !== '1'; } };
    fm.onsubmit = (e) => {
      e.preventDefault();
      const geb = fm.geb.value === '1';
      if (geb && (!fm.an_d.value || !fm.ab_d.value || fm.ab_d.value <= fm.an_d.value)) { el.querySelector('[data-err]').textContent = 'Bitte beide Daten eintragen; der Rückflug muss nach der Ankunft liegen.'; return; }
      closeSheet();
      commit((q) => {
        q.flug = { gebucht: geb, an: { flughafen: fm.an_f.value, datum: fm.an_d.value, zeit: fm.an_z.value }, ab: { flughafen: fm.ab_f.value, datum: fm.ab_d.value, zeit: fm.ab_z.value } };
        if (!geb) { q.start = fm.start.value || null; q.naechte = Math.max(3, Math.min(40, +fm.naechte.value || 13)); }
      }, { msg: 'Reisedaten übernommen' });
    };
  } });
}

// ---------- Speichern-Dialog, Link ----------
function speichernDialog() {
  speichern(E.p);
  sheet({ titel: 'Gespeichert', html: `<div class="saved-big">${icon('haken')}</div><p class="lead">Eure Reiseplanung „${esc(E.p.name)}“ ist auf diesem Gerät gespeichert.</p><p>Sie bleibt auch dann erhalten, wenn ihr die Seite schließt. Zum Weitermachen öffnet ihr die Seite wieder und tippt auf <b>Meine Reiseplanung</b>, dann auf <b>Weitermachen</b>.</p>
    <div class="box-note"><b>Auf einem anderen Gerät weitermachen?</b> Mit „Link kopieren“ schickt ihr euch den aktuellen Stand, zum Beispiel per Mail an euch selbst. Am anderen Gerät den Link öffnen und anmelden.</div>
    <div class="btns"><button type="button" class="btn" data-sclose>Weiter planen</button><button type="button" class="btn btn-ghost" data-link>${icon('extern')}Link kopieren</button><a class="btn btn-ghost" href="#/start" data-sclose>Zur Startseite</a></div>`, onMount: (el) => { el.querySelector('[data-link]').onclick = linkKopieren; } });
}
async function linkKopieren() {
  try {
    const code = await encodeLink(E.p);
    const url = `${location.origin}${location.pathname}#/reise/link/${code}`;
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch { /* */ }
    if (ok) toast('Link kopiert. Jetzt zum Beispiel in eine Mail an euch selbst einfügen.');
    else sheet({ titel: 'Link fürs andere Gerät', html: `<p>Bitte diesen Link markieren und kopieren:</p><textarea class="linkbox" rows="5" readonly>${esc(url)}</textarea>`, onMount: (el) => { const ta = el.querySelector('textarea'); ta.focus(); ta.select(); } });
  } catch { toast('Der Link konnte nicht erstellt werden. Nehmt lieber die Sicherungsdatei.'); }
}

// ---------- Downloads ----------
// Export-Module vorab laden, damit das PDF-Fenster direkt im Klick aufgeht (sonst blockt der Browser)
const MOD = {};
function exporteVorladen() { if (!MOD.buch) import('./bk-buch.js').then((m) => { MOD.buch = m; }).catch(() => {}); if (!MOD.word) import('./bk-word.js').then((m) => { MOD.word = m; }).catch(() => {}); }
async function download(kind, btn) {
  const R = E.R;
  const name = slug(E.p.name).split('-').map((w) => w[0]?.toUpperCase() + w.slice(1)).join('-') || 'Reiseplanung';
  const ctx = { K: C.K, V: C.V, basisTitel: basisLabel(E.p.basis), foto: (n) => { const f = C.D.foto(n); return f ? { ...f, src: new URL(`${f.src}-1600.jpg`, location.href).href } : null; }, base: location.href.split('#')[0] };
  if (kind === 'pdf') {
    try {
      const m = MOD.buch || (MOD.buch = await import('./bk-buch.js'));
      const w = m.buchOeffnen(R, ctx);
      if (!w) toast('Das neue Fenster wurde blockiert. Bitte noch einmal tippen oder Pop-ups für diese Seite erlauben.');
    } catch (e) { console.warn(e); toast('Das PDF konnte gerade nicht erstellt werden.'); }
    return;
  }
  const map = { word: ['wordGesamt', 'Gesamtplan'], 'w-unterk': ['wordUnterkuenfte', 'Unterkuenfte'], 'w-trans': ['wordTransfers', 'Fluege-und-Transfers'], 'w-buch': ['wordBuchungen', 'Buchungsplanung'], 'w-tage': ['wordTage', 'Tagesplan'] };
  const [fn, suff] = map[kind] || [];
  if (!fn) return;
  try {
    btn?.classList.add('is-busy');
    const mod = MOD.word || (MOD.word = await import('./bk-word.js'));
    const bytes = mod[fn](R, ctx);
    saveBlob(bytes, `Reiseplanung_${name}_${suff}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    toast('Word-Datei wird gespeichert');
  } catch (e) { console.warn(e); toast('Die Word-Datei konnte gerade nicht erstellt werden.'); }
  finally { btn?.classList.remove('is-busy'); }
}

// ======================================================================
// Hilfe
// ======================================================================
const HILFE = {
  erste: ['Willkommen in eurer Reiseplanung', [
    ['kalender', 'Die Tage sind schon gefüllt', 'Jeder Tag enthält den ausgearbeiteten Vorschlag. Ihr müsst nichts tun, könnt aber alles ändern.'],
    ['tauschen', 'Tauschen, löschen, hinzufügen', 'Bei jedem Programmpunkt: ⓘ für mehr Infos, Tauschen für eine Alternative, Mülleimer zum Entfernen. Unten am Tag „Hinzufügen“.'],
    ['route', 'Länger oder kürzer bleiben', 'Mit − und + neben jedem Ort ändert ihr die Nächte. Unter „Route und Nächte“ auch die Reihenfolge und die Verkehrsmittel.'],
    ['haken', 'Alles wird gespeichert', 'Jede Änderung landet sofort auf diesem Gerät. Oben seht ihr „Gespeichert“, und „Rückgängig“ holt den letzten Schritt zurück.'],
    ['download', 'Als PDF oder Word mitnehmen', 'Unter „PDF und Word“ bekommt ihr euren aktuellen Stand als Reisebuch oder als bearbeitbare Word-Datei.'],
  ]],
  start: ['So geht die Reiseplanung', [
    ['route', '1. Route wählen', 'Nehmt eine der drei Routen als Basis, zum Beispiel Variante A.'],
    ['pfeil', '2. Richtung festlegen', '„Wie vorgeschlagen“ oder „Richtung umdrehen“. Beide Richtungen sind fertig ausgearbeitet.'],
    ['flug', '3. Flüge eintragen oder nicht', 'Habt ihr schon Flüge, tragt sie ein. Sonst geht es ohne weiter, mit einer Flug-Empfehlung.'],
    ['kalender', '4. Tage anpassen', 'Nächte mit − und +, Programmpunkte tauschen, löschen, hinzufügen, verschieben.'],
    ['haken', '5. Prüfen und mitnehmen', 'Die Prüfung zeigt Umwege und volle Tage. Dann PDF oder Word herunterladen.'],
  ]],
  route: ['Route und Nächte', [
    ['inhalt', 'Reihenfolge ändern', 'Den Griff mit den sechs Punkten links am Ort anfassen und nach oben oder unten ziehen. Am PC geht auch: Griff anklicken, dann Pfeiltasten.'],
    ['plus', 'Nächte ändern', 'Mit − und + rechts am Ort. Eine Nacht mehr ergibt einen neuen, freien Tag; den könnt ihr unter „Tage planen“ füllen.'],
    ['zug', 'Verkehrsmittel wählen', 'Zwischen zwei Orten steht, wie ihr fahrt und wie lange es dauert. Gibt es mehrere Möglichkeiten, wählt ihr sie unter „Wie?“. „Details und Buchen“ zeigt Ablauf und Link.'],
    ['route', 'Richtung umdrehen', 'Oben rechts. Die Tage werden dann aus der ausgearbeiteten Gegenrichtung übernommen.'],
    ['plus', 'Ort hinzufügen', 'Ganz unten. Der Ort wird an der passendsten Stelle eingefügt.'],
  ]],
  tage: ['Tage planen', [
    ['pfeil', 'Tag öffnen', 'Auf einen Tag tippen öffnet ihn. Der Balken zeigt, wie voll der Tag ist.'],
    ['info', 'Mehr erfahren', 'Auf den Titel eines Programmpunkts tippen zeigt den Text; ⓘ öffnet alle Details, am PC daneben, am Handy von unten.'],
    ['tauschen', 'Tauschen', 'Die Pfeile tauschen den Punkt gegen eine andere Idee für diesen Ort, mit Dauer und Beschreibung.'],
    ['muell', 'Entfernen', 'Der Mülleimer nimmt den Punkt heraus. Unten erscheint „Rückgängig“, falls es ein Versehen war.'],
    ['plus', 'Hinzufügen', 'Unten am Tag. Ihr wählt aus Vorschlägen und weiteren Ideen, oder tragt etwas Eigenes ein.'],
    ['inhalt', 'Reihenfolge', 'Am Griff ziehen, auch auf einen anderen Tag am selben Ort.'],
    ['kalender', 'Uhrzeit', 'Das kleine Feld vor dem Titel. Freiwillig, zum Beispiel „09:00“ oder „Nachmittag“.'],
    ['stern', 'Vorschlag übernehmen', 'Setzt den Tag wieder auf den ausgearbeiteten Vorschlag zurück.'],
  ]],
  pruefen: ['Prüfen und Bewertung', [
    ['route', 'Reisefluss', 'Gibt es Umwege oder ein Hin und Her? Wenn eine andere Reihenfolge Zeit spart, schlägt der Baukasten sie vor.'],
    ['zug', 'Fahrzeit', 'Wie viel der Tageszeit ihr unterwegs seid, Flughafenwege eingeschlossen.'],
    ['kalender', 'Tempo', 'Ob Tage zu voll oder sehr leer sind. Reisetage haben weniger Zeit fürs Programm.'],
    ['stern', 'Erlebnis', 'Wie viele Höhepunkte und wie viel Abwechslung drin sind.'],
    ['haken', 'Hinweise', 'Bei jedem Hinweis führt „Ansehen“ an die Stelle; manche lassen sich mit einem Knopf direkt beheben.'],
  ]],
  dokumente: ['PDF und Word', [
    ['buch', 'Reisebuch als PDF', 'Öffnet ein neues Fenster mit eurem Reisebuch. Dort „Als PDF speichern“ antippen und im Druckfenster „Als PDF sichern“ wählen.'],
    ['download', 'Word-Dateien', 'Lassen sich in Word, Pages oder LibreOffice öffnen und bearbeiten. Der Gesamtplan enthält alles; die kleinen Dateien je ein Thema.'],
    ['route', 'Anderes Gerät', '„Link kopieren“ und euch selbst schicken, oder die Sicherungsdatei verwenden.'],
  ]],
};
export function hilfe(topic) {
  const [titel, steps] = HILFE[topic] || HILFE.start;
  sheet({ titel, eyebrow: 'Hilfe', cls: 'hilfe-sheet', html: `<ol class="hsteps-s">${steps.map(([ic, t, x]) => `<li><span class="hs-ic">${icon(ic)}</span><div><b>${esc(t)}</b><p>${esc(x)}</p></div></li>`).join('')}</ol>
    <p class="muted small">Alle Hilfen findet ihr auch unter <a href="#/anleitung" data-sclose>So funktioniert's</a>.</p><div class="btns"><button type="button" class="btn" data-sclose>Verstanden</button></div>` });
}
