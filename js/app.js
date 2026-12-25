// Vietnam · Mai 2027 — Hauptprogramm (Login, Router, Ansichten)
import { parseHeader, deriveKey, decryptWith, fetchBuf, storedKey, storeKey, forgetKey } from './crypto.js?v=f97c3f30';
import { nightsLabel, esc, S, inline, paras, icon, CATS, MODES, normVariante, normAllgemein, kapitelListe, renderBlock, readerPages, gmapsSearch, gmapsDir, addDays, fmtDate, fmtDateLong, linkBtn, creditLine } from './shared.js?v=f97c3f30';
import { svgMap, legendHtml } from './geo.js?v=f97c3f30';
import { mountRouteMap, mountDayMap, destroyMaps } from './map.js?v=f97c3f30';
import { renderPlan, loadPlan, onBeforePrint } from './plan.js?v=f97c3f30';
import { initReise, renderReise, hilfe as reiseHilfe } from './bk.js?v=f97c3f30';

const VER = new URL(import.meta.url).searchParams.get('v') || '';
const $ = (s, r = document) => r.querySelector(s);
const state = { key: null, salt: null, D: null, lastReader: null };

// ---------- Login ----------
async function boot() {
  const form = $('#login-form'), err = $('#login-err'), btn = $('#login-btn'), pw = $('#pw');
  let buf;
  try { buf = await fetchBuf(`data.enc${VER ? `?v=${VER}` : ''}`); } catch { err.textContent = 'Die Reise konnte gerade nicht geladen werden. Bitte prüft die Internetverbindung und ladet die Seite neu.'; return; }
  let head;
  try { head = parseHeader(buf); } catch { err.textContent = 'Die Daten sind beschädigt. Bitte die Seite neu laden.'; return; }
  state.salt = head.salt;
  const k = await storedKey(head.salt);
  if (k) { try { await open(k, buf); return; } catch { forgetKey(); } }
  document.body.classList.add('login-ready');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (!pw.value) { err.textContent = 'Bitte das Passwort eingeben.'; pw.focus(); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span><span>Wird geöffnet …</span>';
    try {
      const key = await deriveKey(pw.value.trim(), head.salt, head.iter);
      const remember = $('#remember').checked;
      await open(key, buf, () => storeKey(key, head.salt, remember));
    } catch (ex) {
      btn.disabled = false; btn.innerHTML = '<span>Öffnen</span>';
      err.textContent = ex && ex.name === 'OperationError' ? 'Das Passwort passt leider nicht. Schaut noch einmal genau auf die Karte, auf Groß- und Kleinschreibung kommt es an.' : 'Das hat nicht geklappt. Bitte die Seite neu laden und noch einmal versuchen.';
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      pw.select();
    }
  });
}

async function open(key, buf, merken) {
  const plain = await decryptWith(key, buf);
  const json = JSON.parse(new TextDecoder().decode(plain));
  if (merken) await merken();
  state.key = key;
  state.D = prepare(json);
  try { initReise({ D: state.D, pic }); } catch (e) { console.warn('Reiseplanung', e); }
  $('#login').remove();
  document.body.classList.remove('is-login');
  const app = $('#app'); app.hidden = false;
  try {
    shell(app);
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeprint', onBeforePrint);
    if (!location.hash || location.hash === '#' || location.hash === '#/') location.replace(sessionStorage.getItem('vn27.gesehen') ? '#/start' : '#/widmung');
    route();
  } catch (e) { console.error('Start', e); }
}

function prepare(j) {
  const order = (j.order || Object.keys(j.varianten || {})).filter((id) => j.varianten?.[id]);
  const v = {};
  for (const id of Object.keys(j.varianten || {})) { try { v[id] = normVariante(j.varianten[id], id); } catch (e) { console.warn('Variante', id, e); } }
  const umgedreht = {};
  for (const [id, raw] of Object.entries(j.varianten || {})) { const von = raw?.umgedreht_von; if (von && v[id] && v[von]) { umgedreht[von] = id; v[id].buchstabe = v[von].buchstabe; v[id].umgedreht = von; } }
  const fotos = j.fotos || {};
  return { order: order.filter((id) => v[id]), v, umgedreht, baukasten: j.baukasten || [], g: normAllgemein(j.allgemein), fotos, files: j.files || {}, cover: j.cover || '', built: j.built || '', foto: (n) => (n && fotos[String(n).split('/').pop()]) || null };
}

// ---------- Bausteine ----------
function pic(name, o = {}) {
  const D = state.D, f = D.foto(name);
  if (!f) return `<div class="ph ${o.cls || ''}"><div class="ph-empty">${icon('lotus')}</div></div>`;
  const alt = o.alt ?? f.caption ?? '';
  const sizes = o.sizes || '100vw';
  const credit = o.credit && creditLine(f) ? `<span class="credit">Foto: ${esc(creditLine(f))}</span>` : '';
  const pos = f.fokus ? ` style="object-position:${esc(f.fokus)}"` : '';
  return `<div class="ph ${o.cls || ''}" style="background-image:url(${f.lqip || ''})"><img src="${f.src}-800.jpg" srcset="${f.src}-800.jpg 800w, ${f.src}-1600.jpg 1600w" sizes="${sizes}" alt="${esc(alt)}"${o.eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${pos}>${credit}</div>`;
}
const capOf = (name) => { const f = state.D.foto(name); if (!f || (!f.caption && !creditLine(f))) return ''; return `<div class="cap">${esc(f.caption)}${creditLine(f) ? `<span class="cr">Foto: ${esc(creditLine(f))}</span>` : ''}</div>`; };
const heroFoto = (v) => {
  if (state.D.foto(v.foto)) return v.foto;
  const others = new Set(state.D.order.filter((id) => id < v.id).map((id) => state.D.v[id]).filter(Boolean).map((x) => x.foto));
  const c = [...v.orte.map((o) => o.foto), ...v.tage.map((t) => t.foto)].filter((n) => state.D.foto(n));
  return c.find((n) => !others.has(n)) || c[0] || v.foto || '';
};
const tagDatum = (v, t) => addDays(v.start, t.nr);
const nights = (v) => v.orte.reduce((s, o) => s + (o.naechte || 0), 0);

function shell(app) {
  const D = state.D;
  app.innerHTML = `<header class="topbar" id="topbar"><a class="brand" href="#/start"><span class="seal">${icon('lotus')}</span><span>Vietnam · Mai 2027</span></a>
    <nav class="nav" aria-label="Hauptmenü">${D.order.map((id) => `<a href="#/v/${id}" data-nav="v/${id}">Variante ${esc(id.toUpperCase())}</a>`).join('')}<a href="#/r/w" data-nav="r/w">Gut zu wissen</a><a href="#/reise" data-nav="reise">Meine Reiseplanung</a><a href="#/anleitung" data-nav="anleitung">So geht's</a></nav>
    <div class="tb-right"><a class="tb-dl" href="#/downloads" data-nav="downloads">${icon('download')}<span>PDFs<em> &amp; Downloads</em></span></a>
    <button class="menu-btn" id="menu-btn" aria-label="Menü öffnen" aria-expanded="false" aria-controls="drawer">${icon('inhalt')}</button></div></header>
    <div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="Menü"><div class="drawer-bg" data-close></div><div class="drawer-panel">
      <button class="menu-btn close" data-close aria-label="Menü schließen">${icon('schliessen')}</button>
      <nav><a href="#/start"><small></small>Übersicht</a>${D.order.map((id) => `<a href="#/v/${id}"><small>${esc(id.toUpperCase())}</small>${esc(D.v[id].titel)}</a>`).join('')}<a href="#/r/w"><small></small>Gut zu wissen</a><a href="#/reise"><small></small>Meine Reiseplanung</a><a href="#/downloads"><small></small>PDFs &amp; Downloads</a><a href="#/anleitung"><small></small>So funktioniert's</a><a href="#/widmung"><small></small>Widmung</a></nav>
      <div class="drawer-foot"><button class="linklike" id="logout">${icon('ausloggen')} Abmelden auf diesem Gerät</button></div></div></div>
    <main id="view" tabindex="-1"></main>`;
  const dr = $('#drawer');
  const close = () => { dr.classList.remove('open'); $('#menu-btn').setAttribute('aria-expanded', 'false'); };
  $('#menu-btn').onclick = () => { dr.classList.add('open'); $('#menu-btn').setAttribute('aria-expanded', 'true'); dr.querySelector('nav a').focus(); };
  dr.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.closest('a')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); $('.toc.open')?.classList.remove('open'); } });
  $('#logout').onclick = () => { forgetKey(); sessionStorage.removeItem('vn27.gesehen'); location.hash = ''; location.reload(); };
  let lastY = 0;
  window.addEventListener('scroll', () => {
    const tb = $('#topbar'); if (!tb) return;
    const y = window.scrollY;
    tb.classList.toggle('solid', y > 40 || tb.dataset.solid === '1');
    tb.classList.toggle('hide', y > 400 && y > lastY + 4);
    if (y < lastY - 4) tb.classList.remove('hide');
    // Blätterleiste beim Lesen nach unten ausblenden, beim Hochwischen und am Seitenende wieder zeigen
    const rn = document.querySelector('.rnav');
    if (rn) {
      const end = y + window.innerHeight > document.documentElement.scrollHeight - 140;
      if (end || y < 80 || y < lastY - 4) rn.classList.remove('hide');
      else if (y > lastY + 4) rn.classList.add('hide');
    }
    lastY = y;
  }, { passive: true });
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('ok'); }, true);
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') { e.target.closest('.ph')?.insertAdjacentHTML('beforeend', `<div class="ph-empty">${icon('lotus')}</div>`); } }, true);
  document.addEventListener('click', onDownloadClick);
  document.addEventListener('click', (e) => {
    const sc = e.target.closest('[data-scroll]');
    if (sc) { const el = document.getElementById(sc.dataset.scroll); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
    if (e.target.closest('.js-logout')) { forgetKey(); sessionStorage.removeItem('vn27.gesehen'); location.hash = ''; location.reload(); }
  });
}

const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
function after(view) {
  view.querySelectorAll('img').forEach((i) => { if (i.complete && i.naturalWidth) i.classList.add('ok'); });
  view.querySelectorAll('.rv').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
}

// ---------- Router ----------
function route() {
  document.body.classList.remove('rp-split', 'rp-dock-on');
  const D = state.D;
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b, c] = h.split('/');
  const view = $('#view');
  destroyMaps();
  document.body.classList.remove('reading');
  const tb = $('#topbar'); tb.dataset.solid = '0'; tb.classList.remove('hide');
  document.querySelectorAll('.nav a, .tb-dl').forEach((n) => n.classList.toggle('on', h.startsWith(n.dataset.nav)));
  let title = 'Vietnam · Mai 2027';
  const keepScroll = a === 'r' && state.lastReader === b;
  if (a === 'widmung') { viewWidmung(view); sessionStorage.setItem('vn27.gesehen', '1'); }
  else if (a === 'v' && D.v[b]) { viewVariante(view, D.v[b], c); title = `${D.v[b].titel} · Vietnam`; }
  else if (a === 'r' && (b === 'w' || D.v[b])) { viewReader(view, b, c); }
  else if (a === 'plan' && D.v[b]) { tb.dataset.solid = '1'; renderPlan(view, D.v[b], D); title = 'Mein Plan · Vietnam'; }
  else if (a === 'plan') { tb.dataset.solid = '1'; viewPlanChoose(view); title = 'Mein Plan · Vietnam'; }
  else if (a === 'reise') { tb.dataset.solid = '1'; renderReise(view, [a, b, c]); title = 'Meine Reiseplanung · Vietnam'; }
  else if (a === 'downloads') { tb.dataset.solid = '1'; viewDownloads(view); title = 'PDFs & Downloads · Vietnam'; }
  else if (a === 'anleitung') { tb.dataset.solid = '1'; viewAnleitung(view); title = "So funktioniert's · Vietnam"; }
  else viewStart(view);
  state.lastReader = a === 'r' ? b : null;
  tb.classList.toggle('solid', window.scrollY > 40 || tb.dataset.solid === '1');
  document.title = title;
  if (!(a === 'v' && c === 'karte')) window.scrollTo({ top: 0, behavior: keepScroll ? 'instant' : 'instant' });
  after(view);
}

// ---------- Widmung ----------
function viewWidmung(view) {
  const D = state.D, w = D.g.widmung;
  const foto = S(D.g.raw?.widmung?.foto) || D.cover;
  view.innerHTML = `<section class="widmung">${pic(foto, { eager: true, credit: true })}<div class="widmung-card"><div class="seal-big">${icon('lotus')}</div>
    <p class="eyebrow c" style="justify-content:center">Weihnachten 2026</p>
    <h1>${esc(w.titel)}</h1>
    <div class="ornament">${icon('stern')}</div>
    <div class="widmung-text">${paras(w.text || 'In den freien Tagen zwischen den Jahren ist genau die richtige Zeit, um von der nächsten großen Reise zu träumen. Hier ist eine, für euch ausgearbeitet.')}</div>
    ${w.gruss ? `<p class="widmung-gruss">${inline(w.gruss)}</p>` : '<div style="height:24px"></div>'}
    <div class="btns" style="justify-content:center"><a class="btn" href="#/start">Zur Reise ${icon('pfeil')}</a><a class="btn btn-ghost" href="#/anleitung">So funktioniert die Seite</a></div></div></section>`;
}

// ---------- Start ----------
function viewStart(view) {
  const D = state.D;
  const vs = D.order.map((id) => D.v[id]);
  const kaps = kapitelListe(D.g).filter((k) => k.key !== 'reisestil');
  const cmp = [
    ['Route', (v) => esc(v.untertitel || v.orte.map((o) => o.name).join(' · '))],
    ['Nächte und Stationen', (v) => esc([nights(v) && `${nights(v)} Nächte`, v.orte.filter((o) => !o.abstecher).length && `${v.orte.filter((o) => !o.abstecher).length} Stationen`].filter(Boolean).join(', '))],
    ['Anreise', (v) => esc(v.anreise ? [v.anreise.art, [v.anreise.hin, v.anreise.zurueck].filter(Boolean).join(' · ')].filter(Boolean).join(': ') : '')],
    ['Für euch, wenn …', (v) => inline(v.fuer_wen)],
    ['Beste Zeit', (v) => inline(v.beste_zeit)],
  ].filter(([, f]) => vs.some((v) => f(v)));
  view.innerHTML = `<section class="hero">${pic(D.cover || heroFoto(vs[0] || { orte: [], tage: [] }), { eager: true, credit: true })}<div class="hero-in">
      <p class="eyebrow eyebrow-light">Vietnam · Mai 2027</p>
      <h1>${vs.length === 1 ? 'Eine Reise durch Vietnam' : `${['', 'Ein', 'Zwei', 'Drei', 'Vier'][vs.length] || vs.length} Wege durch Vietnam`}</h1>
      <p class="lead">Zwei Wochen im Mai, selbst organisiert, mit Zug, Boot und hier und da einem Fahrer. Blättert durch die Routen, vergleicht und übernehmt euren Favoriten als eigenen Plan.</p>
      <div class="btns"><a class="btn btn-light" href="#/start" data-scroll="varianten">Die Routen ansehen</a><a class="btn btn-red" href="#/reise">${icon('route')}Meine Reiseplanung</a><a class="btn btn-ghost" style="--fg:#fff" href="#/downloads">${icon('download')}PDFs</a></div>
      <p class="hero-help"><a href="#/anleitung">${icon('info')}Neu hier? So funktioniert die Seite</a></p>
    </div><span class="scroll-cue" aria-hidden="true"></span></section>
    <section class="section big-tiles-sec"><div class="wrap"><div class="big-tiles">
      <a class="big-tile bt-plan rv" href="#/reise"><span class="bt-ic">${icon('route')}</span><span class="bt-t"><small>Neu</small><b>Meine Reiseplanung</b><span>Route wählen, Richtung umdrehen, Nächte und Tage anpassen. Wird automatisch gespeichert, am Ende als PDF oder Word.</span></span><span class="bt-go">Jetzt planen ${icon('pfeil')}</span></a>
      <a class="big-tile bt-help rv" href="#/anleitung"><span class="bt-ic">${icon('info')}</span><span class="bt-t"><small>Anleitung</small><b>So geht's</b><span>Schritt für Schritt erklärt: Routen, Karte, Reiseplanung, PDFs und Word.</span></span><span class="bt-go">Ansehen ${icon('pfeil')}</span></a>
    </div></div></section>
    ${D.g.reisestil ? `<section class="section intro"><div class="wrap narrow rv"><p class="eyebrow">So reist ihr</p>${paras(D.g.reisestil).replace('<p>', '<p class="lead big">')}</div></section>` : ''}
    <section class="section" id="varianten"><div class="wrap">
      <div class="section-head rv"><p class="eyebrow">Zur Auswahl</p><h2>Eure Routen</h2><p class="muted narrow" style="margin-left:0">Jede Route ist zwei Wochen lang, mit Abflug an einem Samstag. Tippt eine Karte an, um sie zu öffnen.</p></div>
      <div class="vcards">${vs.map((v, i) => `<a class="vcard rv" style="transition-delay:${i * 90}ms" href="#/v/${v.id}">${pic(heroFoto(v), { sizes: '(min-width:720px) 33vw, 100vw' })}${v.id === 'a' ? '<span class="tag-main">Hauptroute</span>' : ''}<span class="letter"><small>Variante</small>${esc(v.buchstabe)}</span><div class="vcard-in"><h3>${esc(v.titel)}</h3><p>${esc(v.untertitel)}</p><span class="more">Ansehen ${icon('pfeil')}</span></div></a>`).join('')}</div>
      <a class="dl-band rv" href="#/downloads"><span class="fi">PDF</span><span><b>Lieber auf Papier oder am PC?</b><span>Jede Route gibt es als PDF zum Ausdrucken, dazu Excel-Plan und Karte für Google My Maps.</span></span><span class="go">Zu den Downloads ${icon('pfeil')}</span></a>
    </div></section>
    ${vs.length > 1 && cmp.length ? `<section class="section"><div class="wrap"><div class="section-head rv"><p class="eyebrow">Im Vergleich</p><h2>Welche passt zu euch?</h2></div>
      <div class="compare rv">${cmp.map(([lab, f]) => `<div class="cmp-row"><h3>${esc(lab)}</h3><div class="cmp-cells">${vs.map((v) => `<div class="cmp-cell"><b>${esc(v.buchstabe)}</b><span>${f(v) || '<span class="muted">–</span>'}</span></div>`).join('')}</div></div>`).join('')}</div></div></section>` : ''}
    ${kaps.length ? `<section class="section"><div class="wrap"><div class="section-head rv"><p class="eyebrow">Für alle Routen</p><h2>Gut zu wissen</h2></div>
      <div class="tiles">${kaps.map((k, i) => `<a class="tile rv" href="#/r/w/k-${k.id}"><span class="n">${String(i + 1).padStart(2, '0')}</span><b>${esc(k.titel)}</b></a>`).join('')}</div></div></section>` : ''}
    <section class="section"><div class="wrap narrow"><div class="end-cta rv"><p class="eyebrow eyebrow-light c" style="justify-content:center">Meine Reiseplanung</p><h2>Aus einer Route eure Reise machen</h2><p>Route und Richtung wählen, Nächte und Tage anpassen, prüfen lassen und als PDF oder Word mitnehmen.</p><div class="btns"><a class="btn btn-light" href="#/reise">Zur Reiseplanung</a></div></div></div></section>
    ${footer()}`;
}
function footer() {
  return `<footer class="foot"><div class="wrap"><a class="brand" href="#/start"><span class="seal">${icon('lotus')}</span><span>Vietnam · Mai 2027</span></a>
    <div class="foot-links"><a href="#/r/w/quellen">Quellen</a><a href="#/r/w/bilder">Bildnachweis</a><a href="#/downloads">PDFs &amp; Downloads</a><a href="#/anleitung">So funktioniert's</a><a href="#/widmung">Widmung</a><button type="button" class="linklike js-logout">Abmelden auf diesem Gerät</button></div>
    <small>Karten: Leaflet, Kartengrundlage und Satellitenbilder © Esri und Mitwirkende (u. a. OpenStreetMap). Alle Angaben ohne Gewähr; Fahrpläne und Einreiseregeln bitte vor der Reise prüfen.${state.D.built ? ` Stand ${esc(state.D.built)}.` : ''}</small></div></footer>`;
}

// ---------- Variante ----------
function anreiseCard(v) {
  const a = v.anreise; if (!a) return '';
  const bt = v.beispieltermin;
  return `<div class="anreise-card rv"><p class="eyebrow">${icon('flug')} Anreise</p><h3>${esc(a.art || 'Flug')}</h3>
    <div class="flight">${a.hin ? `<div><span>Hin</span><b>${esc(a.hin)}</b></div>` : ''}${a.zurueck ? `<div><span>Zurück</span><b>${esc(a.zurueck)}</b></div>` : ''}</div>
    ${paras(a.warum)}${a.tipps.length ? `<ul class="fine-list">${a.tipps.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>` : ''}
    ${bt.abflug ? `<div class="termin"><b>Beispieltermin:</b> ${esc(bt.abflug)}${bt.rueckkehr ? ` bis ${esc(bt.rueckkehr)}` : ''}${bt.hinweis ? `<br>${inline(bt.hinweis)}` : ''}</div>` : ''}</div>`;
}
function dlItems(v) {
  const f = state.D.files[v.id] || {};
  return [
    f.pdf && { k: 'pdf', lab: 'PDF', t: 'Reisebuch als PDF', s: 'Zum Lesen, Ausdrucken und Weitergeben' },
    f.xlsx && { k: 'xlsx', lab: 'XLSX', t: 'Reiseplan für Excel', s: 'Ein Startdatum, alle Tage rechnen sich aus' },
    f.kml && { k: 'kml', lab: 'KML', t: 'Karte für Google My Maps', s: 'Route und Hotspots zum Importieren' },
  ].filter(Boolean);
}
const dlBtns = (v, items) => `<div class="dl-grid">${items.map((i) => `<button type="button" class="dl rv" data-dl="${v.id}:${i.k}"><span class="fi">${i.lab}</span><span><b>${esc(i.t)}</b><span>${esc(i.s)}</span></span>${icon('download', 'ic dl-ic')}</button>`).join('')}</div>`;
const MYMAPS = `<details class="howto rv"><summary>So kommt die Karte in Google My Maps</summary><ol><li>Die KML-Datei oben herunterladen.</li><li>Am PC <a href="https://www.google.com/maps/d/" target="_blank" rel="noopener">google.com/maps/d</a> öffnen und mit dem Google-Konto anmelden.</li><li>„Neue Karte erstellen“, dann in der Ebene auf „Importieren“ klicken und die KML-Datei auswählen.</li><li>Fertig: Route und Hotspots erscheinen auf der Karte. Die Karte findet ihr danach auch in der Google-Maps-App unter „Gespeichert“ → „Karten“.</li></ol></details>`;
function downloads(v) {
  const items = dlItems(v), f = state.D.files[v.id] || {};
  if (!items.length) return '';
  return `<section class="section" id="downloads"><div class="wrap"><div class="section-head rv"><p class="eyebrow">Zum Mitnehmen</p><h2>Herunterladen</h2></div>
    ${dlBtns(v, items)}${f.kml ? MYMAPS : ''}
  </div></section>`;
}
function viewDownloads(view) {
  const D = state.D;
  view.innerHTML = `<header class="plan-head"><div class="wrap"><p class="eyebrow">Zum Mitnehmen</p><h1>PDFs &amp; Downloads</h1><p>Jede Route als Reisebuch zum Ausdrucken, als Excel-Plan zum Weiterplanen am PC und als Karte für Google My Maps. Einfach antippen, die Datei wird gespeichert.</p></div></header>
    <section class="section" style="padding-top:34px"><div class="wrap"><a class="dl-band" href="#/reise" style="margin:0 0 36px"><span class="fi">${icon('route')}</span><span><b>Eure eigene Planung als PDF und Word</b><span>In „Meine Reiseplanung“ bekommt ihr euren aktuellen Stand: Reisebuch, Word-Gesamtplan, Unterkünfte, Transfers und Buchungen.</span></span><span class="go">Zur Reiseplanung ${icon('pfeil')}</span></a>${D.order.map((id) => { const v = D.v[id], items = dlItems(v); const rv = D.umgedreht?.[id] && D.v[D.umgedreht[id]], ri = rv ? dlItems(rv) : []; return items.length ? `<div class="dl-var"><h2><span class="letter-s">${esc(v.buchstabe)}</span><span>${v.id === 'a' ? '<small>Hauptroute</small>' : ''}${esc(v.titel)}</span></h2>${dlBtns(v, items)}${ri.length ? `<h3 class="dl-rev">${icon('route')}Andersherum: ${esc(rv.untertitel || rv.titel)}</h3>${dlBtns(rv, ri)}` : ''}</div>` : ''; }).join('')}
      ${MYMAPS}
      <div class="note" style="margin-top:28px"><p><b>Wo landen die Dateien?</b> Am PC im Ordner „Downloads“. Am iPhone fragt Safari kurz nach, dann liegen sie in der App „Dateien“ unter „Downloads“; am Android-Handy in „Dateien“ oder „Downloads“.</p><p style="margin-top:8px">Eure eigene, angepasste Reise bekommt ihr unter <a href="#/reise">„Meine Reiseplanung“</a> als PDF und Word.</p></div>
    </div></section>${footer()}`;
}
function viewAnleitung(view) {
  const step = (n, ic, t, body, link) => `<li class="hstep rv"><span class="hnum">${n}</span><div><h3>${icon(ic)}${t}</h3>${body}${link || ''}</div></li>`;
  view.innerHTML = `<header class="plan-head"><div class="wrap"><p class="eyebrow">Anleitung</p><h1>So funktioniert's</h1><p>Die Seite funktioniert am Handy und am PC. Zum Stöbern reicht das Handy, zum Planen ist der PC bequemer. In sieben Schritten kennt ihr alles.</p></div></header>
    <section class="section" style="padding-top:34px"><div class="wrap narrow"><ol class="hsteps">
      ${step(1, 'lotus', 'Routen ansehen', '<p>Auf der Startseite stehen drei Routen. Variante A ist die Hauptroute, B und C sind Alternativen. Unter „Welche passt zu euch?“ seht ihr sie im Vergleich. Tippt eine Route an, um sie zu öffnen.</p>', '<a class="btn btn-s" href="#/start">Zur Startseite</a>')}
      ${step(2, 'buch', 'Durchblättern', '<p>Mit „Reise durchblättern“ lest ihr die Route wie ein Buch: erst der Auftakt, dann jeder Ort und jeder Tag. Am Handy wischt ihr nach links und rechts, am PC nehmt ihr die Pfeiltasten oder die Pfeile unten. Über „Inhalt“ springt ihr direkt zu einem Tag.</p>')}
      ${step(3, 'karte', 'Die Karte', '<p>Jede Route hat eine Karte mit allen Hotspots. Tippt einen Punkt an: Dann seht ihr Foto, kurze Beschreibung und einen Knopf, der den Ort in Google Maps öffnet. Oben filtert ihr nach Natur, Tieren, Aussicht und mehr, „Vollbild“ macht die Karte groß. Auf jeder Tagesseite gibt es außerdem die Tagesroute in Google Maps.</p>')}
      ${step(4, 'zug', 'Züge, Busse und Boote', '<p>Bei jedem Tag steht unter „Unterwegs“, wie ihr weiterkommt, mit direkten Links zum Buchen. Was ihr vor der Reise reservieren solltet, steht bei jeder Route gesammelt unter „Vorab buchen“. Den Zeitplan von Weihnachten bis zum Abflug findet ihr unter „Gut zu wissen“ → „Reiseplanung Schritt für Schritt“.</p>', '<a class="btn btn-s btn-ghost" href="#/r/w/k-planung">Reiseplanung Schritt für Schritt</a>')}
      ${step(5, 'route', 'Meine Reiseplanung', '<p>Hier macht ihr aus einer Route eure eigene Reise. Ihr wählt die Route, zum Beispiel Variante A, und die Richtung: wie vorgeschlagen oder umgedreht. Wer schon Flüge hat, trägt sie ein.</p><p>Danach ist jeder Tag mit dem Vorschlag gefüllt. Bei jedem Programmpunkt gibt es <b>ⓘ</b> für mehr Infos, <b>Tauschen</b> für eine Alternative und den <b>Mülleimer</b> zum Entfernen. Unten am Tag fügt ihr mit <b>Hinzufügen</b> etwas dazu, am Griff mit den sechs Punkten ändert ihr die Reihenfolge. Uhrzeiten könnt ihr eintragen, müsst aber nicht. Mit <b>−</b> und <b>+</b> neben jedem Ort bleibt ihr länger oder kürzer.</p><p>Unter <b>Prüfen</b> rechnet die Seite Wegezeiten nach und zeigt Umwege oder zu volle Tage. Unter <b>PDF und Word</b> holt ihr euch den aktuellen Stand: als schönes Reisebuch, als Word-Gesamtplan oder als einzelne Übersichten für Unterkünfte, Transfers und Buchungen.</p><p>Alles wird bei jeder Änderung automatisch auf diesem Gerät gespeichert. Für ein anderes Gerät gibt es „Link kopieren“ und die Sicherungsdatei. Überall hilft der Knopf <b>Hilfe</b>.</p>', '<a class="btn btn-s" href="#/reise">Zur Reiseplanung</a>')}
      ${step(6, 'download', 'PDFs und Downloads', '<p>Oben rechts ist immer der Knopf „PDFs“. Dort gibt es jede Route als Reisebuch zum Ausdrucken, als Excel-Plan und als Karte für Google My Maps. Die PDFs enthalten alles, was auch hier steht.</p>', '<a class="btn btn-s" href="#/downloads">Zu den Downloads</a>')}
      ${step(7, 'info', 'Anmelden und Abmelden', '<p>Mit „Auf diesem Gerät merken“ müsst ihr das Passwort nur einmal eingeben. Auf einem fremden Gerät lasst ihr das Häkchen weg. Abmelden geht ganz unten auf jeder Seite.</p><p>Tipp fürs Handy: Im Browser „Zum Home-Bildschirm“ wählen, dann habt ihr die Reise wie eine App.</p>')}
    </ol>
    <div class="note" style="margin-top:34px"><p><b>Noch ein Hinweis:</b> Gebucht ist noch nichts. Preise und Fahrpläne für Mai 2027 gibt es oft erst kurz vorher; Stellen mit „bitte prüfen“ schaut ihr am besten beim Buchen noch einmal nach.</p></div>
    </div></section>${footer()}`;
}
function viewVariante(view, v, sub) {
  const D = state.D;
  const firstDay = v.tage[0];
  let lastOrt = null;
  view.innerHTML = `<section class="hero">${pic(heroFoto(v), { eager: true, credit: true })}<div class="hero-in">
      <p class="eyebrow eyebrow-light">Variante ${esc(v.buchstabe)}${v.id === 'a' ? ' · Hauptroute' : ''}</p>
      <h1>${esc(v.titel)}</h1>${v.untertitel ? `<p class="sub">${esc(v.untertitel)}</p>` : ''}
      <div class="btns">${firstDay || v.orte.length ? `<a class="btn btn-light" href="#/r/${v.id}/auftakt">${icon('buch')}Reise durchblättern</a>` : ''}<a class="btn btn-red" href="#/reise/neu/${v.id}">${icon('route')}Als Reiseplanung übernehmen</a>${state.D.files[v.id]?.pdf ? `<button type="button" class="btn btn-ghost" style="--fg:#fff" data-dl="${v.id}:pdf">${icon('download')}<b>PDF herunterladen</b></button>` : ''}</div>
      ${richtungLink(v)}
    </div><span class="scroll-cue" aria-hidden="true"></span></section>
    <section class="section"><div class="wrap"><div class="intro-grid">
      <div class="rv">${v.teaser ? `<p class="lead" style="font-size:1.45rem">${inline(v.teaser)}</p>` : ''}
        ${v.eckdaten.length ? `<div class="eck n${v.eckdaten.length}">${v.eckdaten.map((e) => `<div><b>${esc(e.wert)}</b><span>${esc(e.label)}</span></div>`).join('')}</div>` : ''}
        <div class="facts" style="margin-top:28px">${v.fuer_wen ? `<div class="fact"><h4>Für euch, wenn …</h4><p>${inline(v.fuer_wen)}</p></div>` : ''}${v.beste_zeit ? `<div class="fact"><h4>Beste Zeit</h4><p>${inline(v.beste_zeit)}</p></div>` : ''}</div></div>
      <div>${v.highlights.length ? `<div class="rv"><p class="eyebrow">Höhepunkte</p><ol class="hl">${v.highlights.map((h) => `<li><span>${esc(h.titel)}${h.text ? `<small>${inline(h.text)}</small>` : ''}</span></li>`).join('')}</ol></div>` : ''}</div>
    </div>${v.anreise ? `<div style="margin-top:48px">${anreiseCard(v)}</div>` : ''}</div></section>
    <section class="section map-section" id="karte"><div class="wrap"><div class="section-head rv"><p class="eyebrow">Interaktive Karte</p><h2>Route und Hotspots</h2><p class="muted">Tippt auf einen Punkt für Foto, Text und den Weg in Google Maps.</p></div>
      <div class="filters" id="filters" aria-label="Hotspots filtern"></div>
      <div class="map-wrap" id="mapwrap"><div class="map" id="map" role="region" aria-label="Karte der Route"></div><div class="map-tools"><button class="map-tool" id="mapfull" type="button">${icon('karte')}<span>Vollbild</span></button></div></div>
      ${legendHtml(v)}</div></section>
    ${v.orte.length ? `<section class="section"><div class="wrap"><div class="section-head rv"><p class="eyebrow">Stationen</p><h2>${v.orte.filter((o) => !o.abstecher).length} Stationen, ${nights(v) || '–'} Nächte</h2></div>
      <div class="strip">${v.orte.map((o, i) => { const pg = v.tage.find((t) => t.ort === o.id); return `<a class="ortcard rv" href="#/r/${v.id}/${o.einleitung || o.foto ? `ort-${o.id}` : pg ? `tag-${pg.nr}` : 'auftakt'}">${pic(o.foto, { sizes: '(min-width:720px) 33vw, 82vw' })}<div class="ortcard-in"><span class="n">${o.abstecher ? 'Abstecher' : `${String(o.nr).padStart(2, '0')}${nightsLabel(o) ? ` · ${nightsLabel(o)}` : ''}`}</span><h3>${esc(o.name)}</h3>${o.einleitung ? `<p>${esc(o.einleitung.split(/\n\s*\n/)[0])}</p>` : ''}</div></a>`; }).join('')}</div></div></section>` : ''}
    ${v.tage.length ? `<section class="section"><div class="wrap narrow"><div class="section-head rv"><p class="eyebrow">Tag für Tag</p><h2>Der Ablauf</h2><p class="muted">${v.beispieltermin.abflug ? `Wochentage nach dem Beispieltermin mit Abflug ${esc(v.beispieltermin.abflug)}.` : ''}</p></div>
      <ul class="days rv">${v.tage.map((t) => { const o = v.ortById[t.ort]; const headRow = o && o.id !== lastOrt ? `<li class="ort-head">${esc(o.name)}</li>` : ''; lastOrt = o?.id; const d = tagDatum(v, t); return `${headRow}<li><a href="#/r/${v.id}/tag-${t.nr}"><span class="d">${t.nr}<small>${esc(t.wochentag || fmtDate(d).slice(0, 2))}</small></span><span class="t">${esc(t.titel || `Tag ${t.nr}`)}</span>${icon('pfeil')}</a></li>`; }).join('')}</ul>
      <div class="btns" style="margin-top:28px"><a class="btn" href="#/r/${v.id}/auftakt">${icon('buch')}Reise durchblättern</a><a class="btn btn-ghost" href="#/reise/neu/${v.id}">${icon('route')}Als Reiseplanung übernehmen</a></div></div></section>` : ''}
    ${v.vorab_buchen.length || v.nicht_selbst.length ? `<section class="section"><div class="wrap narrow"><div class="section-head rv"><p class="eyebrow">Vor der Reise</p><h2>Vorab buchen</h2></div>${vorabHtml(v)}</div></section>` : ''}
    ${downloads(v)}
    ${footer()}`;
  const filt = $('#filters');
  setTimeout(() => {
    const map = mountRouteMap($('#map'), v, D, filt);
    const wrap = $('#mapwrap');
    $('#mapfull').onclick = () => { wrap.classList.toggle('full'); $('#mapfull span').textContent = wrap.classList.contains('full') ? 'Schließen' : 'Vollbild'; document.body.style.overflow = wrap.classList.contains('full') ? 'hidden' : ''; map?.invalidateSize(); };
    if (!map) $('#mapfull').remove();
    if (sub === 'karte') $('#karte').scrollIntoView();
  }, 0);
}
function richtungLink(v) {
  const D = state.D;
  const other = v.umgedreht || D.umgedreht?.[v.id];
  const o = other && D.v[other];
  if (!o) return '';
  const st = (x) => { const a = x.orte.filter((y) => y.naechte > 0 && !y.abstecher); return `${a[0]?.name} → ${a[a.length - 1]?.name}`; };
  return `<p class="hero-help"><a href="#/v/${o.id}">${icon('route')}${v.umgedreht ? `Wie vorgeschlagen ansehen: ${esc(st(o))}` : `Andersherum ansehen: ${esc(st(o))}`}</a></p>`;
}
function vorabHtml(v) {
  return `${v.vorab_buchen.length ? `<ul class="check-list">${v.vorab_buchen.map((b) => `<li><span class="box" aria-hidden="true"></span><div><b>${esc(b.was)}</b><span>${esc([b.wann, b.wo].filter(Boolean).join(' · '))}</span>${b.url ? `<div class="linkrow">${linkBtn({ url: b.url, label: b.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '') })}</div>` : ''}</div></li>`).join('')}</ul>` : ''}
    ${v.nicht_selbst.length ? `<div class="blk"><h2>Geht nicht allein</h2><div class="alt">${v.nicht_selbst.map((n) => `<div><h3>${esc(n.was)}</h3>${n.warum ? `<p><span class="k">Warum:</span> ${inline(n.warum)}</p>` : ''}${n.wie ? `<p><span class="k">So geht es:</span> ${inline(n.wie)}</p>` : ''}</div>`).join('')}</div></div>` : ''}`;
}

// ---------- Plan-Auswahl ----------
function viewPlanChoose(view) {
  const D = state.D;
  view.innerHTML = `<header class="plan-head"><div class="wrap"><p class="eyebrow">Mein Plan</p><h1>Euer eigener Plan</h1><p>Wählt eine Route. Sie wird als bearbeitbare Kopie auf diesem Gerät gespeichert.</p></div></header>
    <section class="section" style="padding-top:34px"><div class="wrap narrow plan-choose">${D.order.map((id) => { const v = D.v[id], p = loadPlan(id); return `<a class="dl" href="#/plan/${id}" style="text-decoration:none"><span class="fi">${esc(v.buchstabe)}</span><span><b>${esc(v.titel)}</b><span>${p ? `Euer Plan, Abflug ${esc(fmtDate(new Date(p.start + 'T00:00:00Z')))}` : 'Noch nicht übernommen'}</span></span></a>`; }).join('')}</div></section>${footer()}`;
}

// ---------- Blättern ----------
function viewReader(view, ctx, pageId) {
  const D = state.D;
  const v = ctx === 'w' ? null : D.v[ctx];
  const pages = readerPages(v, D.g);
  let idx = Math.max(0, pages.findIndex((p) => p.id === pageId));
  if (!pageId || pages.findIndex((p) => p.id === pageId) < 0) { history.replaceState(null, '', `#/r/${ctx}/${pages[idx].id}`); }
  const page = pages[idx];
  const prevIdx = state.readerIdx?.[ctx];
  const dir = prevIdx != null && prevIdx > idx ? 'from-left' : '';
  state.readerIdx = { ...(state.readerIdx || {}), [ctx]: idx };
  document.body.classList.add('reading');
  const back = v ? `#/v/${v.id}` : '#/start';
  const prev = pages[idx - 1], next = pages[idx + 1];
  const grp = (p) => (p.kind === 'kapitel' ? 'Gut zu wissen' : p.kind === 'quellen' || p.kind === 'bilder' ? 'Anhang' : v ? 'Die Reise' : '');
  let lastG = '';
  view.innerHTML = `<div class="reader">
    <header class="rbar"><a class="rbtn" href="${back}" aria-label="Schließen">${icon('links')}<span>${v ? `Variante ${esc(v.buchstabe)}` : 'Übersicht'}</span></a>
      <div class="rtitle"><small>${esc(v ? v.titel : 'Gut zu wissen')}</small>${esc(page.kurz)}</div>
      <button class="rbtn" id="tocbtn" aria-expanded="false" aria-controls="toc">${icon('inhalt')}<span class="sr">Inhalt</span></button></header>
    <div class="rprog" aria-hidden="true"><span style="width:${((idx + 1) / pages.length) * 100}%"></span></div>
    <div class="rstage" id="rstage"><article class="rpage ${dir}" aria-live="polite">${renderPage(page, v, ctx, pages, idx)}</article></div>
    <nav class="rnav" aria-label="Blättern">
      <a class="prev ${prev ? '' : 'off'}" href="${prev ? `#/r/${ctx}/${prev.id}` : '#'}" aria-label="Vorherige Seite${prev ? `: ${esc(prev.kurz)}` : ''}">${icon('links')}<span>${esc(prev?.kurz || '')}</span></a>
      <span class="rcount"><b>${idx + 1}</b> / ${pages.length}</span>
      <a class="next ${next ? '' : 'off'}" href="${next ? `#/r/${ctx}/${next.id}` : '#'}" aria-label="Nächste Seite${next ? `: ${esc(next.kurz)}` : ''}"><span>${esc(next?.kurz || '')}</span>${icon('pfeil')}</a></nav>
    <div class="toc" id="toc" role="dialog" aria-modal="true" aria-label="Inhalt"><div class="drawer-bg" data-tclose></div><div class="toc-panel"><h2>Inhalt</h2><ol>${pages.map((p, i) => { const g = grp(p); const gh = g && g !== lastG ? `<li class="grp">${esc(g)}</li>` : ''; lastG = g; return `${gh}<li><a href="#/r/${ctx}/${p.id}"${i === idx ? ' aria-current="page"' : ''}><small>${p.kind === 'tag' ? `Tag ${p.tag.nr}` : String(i + 1).padStart(2, '0')}</small>${esc(p.kind === 'tag' ? p.titel : p.kurz)}</a></li>`; }).join('')}</ol></div></div>
  </div>`;
  const toc = $('#toc');
  $('#tocbtn').onclick = () => { toc.classList.add('open'); $('#tocbtn').setAttribute('aria-expanded', 'true'); toc.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); toc.querySelector('[aria-current]')?.focus(); };
  toc.addEventListener('click', (e) => { if (e.target.closest('[data-tclose]') || e.target.closest('a')) toc.classList.remove('open'); });
  // Wischen
  const stage = $('#rstage');
  let sx = 0, sy = 0, st = 0, skip = false;
  stage.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); skip = !!e.target.closest('.leaflet-container, .noswipe, .strip, input, textarea') || e.touches.length > 1; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (skip) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st < 900) { const tgt = dx < 0 ? next : prev; if (tgt) location.hash = `#/r/${ctx}/${tgt.id}`; }
  }, { passive: true });
  // Karte des Tages
  const dm = $('#daymap');
  if (dm) setTimeout(() => mountDayMap(dm, JSON.parse(dm.dataset.pts), JSON.parse(dm.dataset.extra), v, D), 0);
  const ov = $('#ovmap');
  if (ov && v) setTimeout(() => { if (!window.L) ov.innerHTML = svgMap(v, { aspect: 0.9 }); }, 0);
}
document.addEventListener('keydown', (e) => {
  if (!document.body.classList.contains('reading') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  if (document.activeElement?.closest?.('.leaflet-container')) return;
  if (e.key === 'ArrowRight') { const a = $('.rnav .next:not(.off)'); if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); } }
  if (e.key === 'ArrowLeft') { const a = $('.rnav .prev:not(.off)'); if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); } }
});

function renderPage(p, v, ctx, pages, idx) {
  const D = state.D;
  const nextLink = pages[idx + 1] ? `<div class="btns" style="margin-top:48px"><a class="btn" href="#/r/${ctx}/${pages[idx + 1].id}">Weiter: ${esc(pages[idx + 1].kurz)} ${icon('pfeil')}</a></div>` : '';
  if (p.kind === 'auftakt') {
    return `<div class="pg-hero">${pic(heroFoto(v), { eager: true, credit: true })}</div><div class="pg">
      <p class="eyebrow">Variante ${esc(v.buchstabe)}</p><h1>${esc(v.titel)}</h1>${v.untertitel ? `<p class="sub-it">${esc(v.untertitel)}</p>` : ''}
      ${v.teaser ? `<p class="lead dc">${inline(v.teaser)}</p>` : ''}
      ${v.eckdaten.length ? `<div class="eck n${v.eckdaten.length}">${v.eckdaten.map((e) => `<div><b>${esc(e.wert)}</b><span>${esc(e.label)}</span></div>`).join('')}</div>` : ''}
      <div class="facts" style="margin-top:26px">${v.fuer_wen ? `<div class="fact"><h4>Für euch, wenn …</h4><p>${inline(v.fuer_wen)}</p></div>` : ''}${v.beste_zeit ? `<div class="fact"><h4>Beste Zeit</h4><p>${inline(v.beste_zeit)}</p></div>` : ''}</div>
      ${v.highlights.length ? `<div class="blk"><h2>Höhepunkte</h2><ol class="hl">${v.highlights.map((h) => `<li><span>${esc(h.titel)}${h.text ? `<small>${inline(h.text)}</small>` : ''}</span></li>`).join('')}</ol></div>` : ''}
      ${v.orte.some((o) => o.lat != null) ? `<div class="blk"><h2>Die Route</h2><div class="map-wrap" style="background:#E4EEEA">${svgMap(v, { aspect: 0.85 })}</div>${legendHtml(v)}<p style="margin-top:14px"><a href="#/v/${v.id}/karte">Interaktive Karte mit allen Hotspots öffnen</a></p></div>` : ''}
      ${nextLink}</div>`;
  }
  if (p.kind === 'anreise') {
    const ga = D.g.raw?.anreise_allgemein;
    return `<div class="pg"><p class="eyebrow">Anreise</p><h1>Hin und zurück</h1>${anreiseCard(v)}${ga ? `<div class="blk"><h2>${esc(S(ga.titel) || 'Gut zu wissen')}</h2>${renderBlock(ga)}</div>` : ''}${nextLink}</div>`;
  }
  if (p.kind === 'ort') {
    const o = p.ort, days = v.tage.filter((t) => t.ort === o.id);
    return `<div class="pg-ort"><div class="pg-hero">${pic(o.foto, { eager: true, credit: true })}<div class="ort-title"><p class="eyebrow">${o.abstecher ? 'Abstecher' : `Station ${o.nr}${nightsLabel(o) ? ` · ${nightsLabel(o)}` : ''}`}</p><h1>${esc(o.name)}</h1></div></div>
      <div class="pg">${o.einleitung ? `<div class="lead-wrap">${paras(o.einleitung).replace('<p>', '<p class="lead dc">')}</div>` : ''}
      ${o.wohnen ? `<div class="wohnen">${icon('pin')}<span><span class="k">Schön wohnen:</span> ${inline(o.wohnen)}</span></div>` : ''}
      ${days.length ? `<div class="blk"><h2>Eure Tage hier</h2><ul class="days">${days.map((t) => `<li><a href="#/r/${ctx}/tag-${t.nr}"><span class="d">${t.nr}<small>${esc(t.wochentag || fmtDate(tagDatum(v, t)).slice(0, 2))}</small></span><span class="t">${esc(t.titel || `Tag ${t.nr}`)}</span>${icon('pfeil')}</a></li>`).join('')}</ul></div>` : ''}
      ${nextLink}</div></div>`;
  }
  if (p.kind === 'tag') return dayPage(p.tag, v, ctx, nextLink);
  if (p.kind === 'vorab') return `<div class="pg"><p class="eyebrow">Vor der Reise</p><h1>Vorab buchen</h1><p class="lead">Das meiste bucht ihr ganz entspannt vor Ort. Diese wenigen Dinge lohnt es, vorher festzumachen.</p>${vorabHtml(v)}${nextLink}</div>`;
  if (p.kind === 'kapitel') return `<div class="pg"><p class="eyebrow">Gut zu wissen</p><h1>${esc(p.titel)}</h1>${renderBlock(p.kap.wert)}${nextLink}</div>`;
  if (p.kind === 'quellen') {
    const q = [...(v ? v.quellen : []), ...D.g.quellen];
    const seen = new Set(); const qq = q.filter((x) => { const k = x.url || x.titel; if (seen.has(k)) return false; seen.add(k); return true; });
    return `<div class="pg"><p class="eyebrow">Anhang</p><h1>Quellen</h1><p class="muted">Alle Angaben sorgfältig recherchiert, Stand Dezember 2026. Fahrpläne, Öffnungszeiten und Einreiseregeln ändern sich; bitte vor der Reise kurz prüfen.</p>
      ${qq.length ? `<ol class="src">${qq.map((x) => `<li><span>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.titel || x.url)}</a>` : esc(x.titel)}${x.abgerufen ? ` <span class="muted">· abgerufen ${esc(x.abgerufen)}</span>` : ''}</span></li>`).join('')}</ol>` : '<p class="muted">Keine Quellen hinterlegt.</p>'}${nextLink}</div>`;
  }
  if (p.kind === 'bilder') {
    const all = Object.entries(D.fotos).filter(([, f]) => f && (f.autor || f.lizenz || f.quelle));
    return `<div class="pg pg-wide"><p class="eyebrow">Anhang</p><h1>Bildnachweis</h1><p class="muted">Alle Fotos stehen unter freien Lizenzen. Herzlichen Dank an die Fotografinnen und Fotografen.</p>
      ${all.length ? `<div class="credits">${all.map(([n, f]) => `<figure>${pic(n, { sizes: '200px', alt: '' })}<span>${esc(f.caption)}</span><br>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(creditLine(f) || 'Quelle')}</a>` : esc(creditLine(f))}${f.lizenz_url ? ` · <a href="${esc(f.lizenz_url)}" target="_blank" rel="noopener">Lizenz</a>` : ''}</figure>`).join('')}</div>` : '<p class="muted">Noch keine Bildnachweise hinterlegt.</p>'}
      ${v ? `<div class="end-cta"><h2>Gute Reise!</h2><p>Chúc thượng lộ bình an.</p><div class="btns"><a class="btn btn-light" href="#/reise/neu/${v.id}">${icon('route')}Als Reiseplanung übernehmen</a>${state.D.files[v.id]?.pdf ? `<button type="button" class="btn btn-ghost" style="--fg:#fff" data-dl="${v.id}:pdf">${icon('download')}<b>PDF herunterladen</b></button>` : ''}<a class="btn btn-ghost" style="--fg:#fff" href="#/v/${v.id}">Zur Übersicht</a></div></div>` : ''}</div>`;
  }
  return '';
}

function dayPage(t, v, ctx, nextLink) {
  const D = state.D;
  const o = v.ortById[t.ort];
  const d = tagDatum(v, t);
  const foto = t.foto || o?.foto;
  const pts = t.programm.filter((x) => x.ort && x.ort.lat != null && x.ort.lng != null).map((x) => ({ lat: x.ort.lat, lng: x.ort.lng, label: x.ort.name || x.titel, sub: x.titel !== x.ort.name ? x.titel : '', gmaps: x.ort.gmaps, name: x.ort.name }));
  const near = (h) => pts.some((p) => Math.abs(p.lat - h.lat) < 0.002 && Math.abs(p.lng - h.lng) < 0.002);
  const extra = v.hotspots.filter((h) => h.tag === t.nr && h.lat != null && !near(h));
  const dirPts = t.programm.map((x) => x.ort).filter((x) => x && (x.gmaps || x.lat != null));
  const dir = gmapsDir(dirPts);
  return `<div class="pg-hero">${pic(foto, { eager: true })}<div class="daynum"><small>${esc(t.wochentag || fmtDate(d).slice(0, 2))} · ${esc(o?.name || '')}</small>Tag ${t.nr}</div></div>
    ${capOf(foto) ? `<div class="pg" style="padding-top:0;padding-bottom:0">${capOf(foto)}</div>` : ''}
    <div class="pg"><p class="eyebrow">${esc(o?.name || '')}${v.beispieltermin.abflug ? ` · ${esc(fmtDateLong(d))}` : ''}</p>
    <h1>${esc(t.titel || `Tag ${t.nr}`)}</h1>
    ${t.einleitung ? paras(t.einleitung).replace('<p>', '<p class="lead dc">') : ''}
    ${t.programm.length ? `<div class="blk"><h2>Der Tag</h2><ol class="tl">${t.programm.map((x) => `<li>${x.zeit ? `<span class="z">${esc(x.zeit)}</span>` : ''}<h3>${esc(x.titel)}</h3>${paras(x.text)}${x.tipp ? `<p class="tipp"><b>Tipp:</b> ${inline(x.tipp)}</p>` : ''}${x.ort ? `<a class="place" href="${esc(gmapsSearch(x.ort))}" target="_blank" rel="noopener">${icon('pin')}${esc(x.ort.name || 'Karte')}</a>` : ''}</li>`).join('')}</ol></div>` : ''}
    ${t.unterwegs.length ? `<div class="blk"><h2>Unterwegs</h2><div class="mv">${t.unterwegs.map((u) => { const m = MODES[u.art] || MODES.auto; return `<div class="mvc" style="--c:${m.color}"><span class="mi">${icon(m.icon)}</span><div><h3>${esc(u.von && u.nach ? `${u.von} → ${u.nach}` : u.von || u.nach || m.label)}</h3><div class="meta"><span>${esc(m.label)}</span>${u.dauer ? `<span>${esc(u.dauer)}</span>` : ''}${u.selbst ? '' : '<span class="ns">mit Anbieter</span>'}</div>${paras(u.wie)}${u.buchen ? `<p><span class="k">Buchen:</span> ${inline(u.buchen)}</p>` : ''}${u.links.length ? `<div class="linkrow">${u.links.map(linkBtn).join('')}</div>` : ''}</div></div>`; }).join('')}</div></div>` : ''}
    ${t.essen.length ? `<div class="blk"><h2>Essen und Trinken</h2><ul class="eat">${t.essen.map((e) => `<li><b>${esc(e.name)}</b>${e.was ? `<span>${inline(e.was)}</span>` : ''}<a class="lbtn" href="${esc(gmapsSearch(e))}" target="_blank" rel="noopener" aria-label="${esc(e.name)} in Google Maps">${icon('pin', 'ic')}Karte</a></li>`).join('')}</ul></div>` : ''}
    ${t.alternativen.length ? `<div class="blk"><h2>Oder so</h2><div class="alt">${t.alternativen.map((a) => `<div>${a.titel ? `<h3>${esc(a.titel)}</h3>` : ''}${paras(a.text)}</div>`).join('')}</div></div>` : ''}
    ${t.gut_zu_wissen.length ? `<div class="blk"><h2>Gut zu wissen</h2><div class="note"><ul class="fine-list">${t.gut_zu_wissen.map((g) => `<li>${inline(g)}</li>`).join('')}</ul></div></div>` : ''}
    ${pts.length || extra.length || dir ? `<div class="blk"><h2>Karte des Tages</h2>${pts.length || extra.length ? `<div class="daymap noswipe" id="daymap" data-pts="${esc(JSON.stringify(pts))}" data-extra="${esc(JSON.stringify(extra))}"></div>` : ''}${dir ? `<a class="btn btn-ghost" href="${esc(dir)}" target="_blank" rel="noopener">${icon('route')}Tagesroute in Google Maps</a>` : ''}</div>` : ''}
    ${nextLink}</div>`;
}

// ---------- Downloads (verschlüsselt) ----------
async function onDownloadClick(e) {
  const b = e.target.closest('[data-dl]'); if (!b) return;
  const [vid, kind] = b.dataset.dl.split(':');
  const f = state.D.files[vid]?.[kind]; if (!f) return;
  b.classList.add('is-busy');
  const lab = b.querySelector('b'); const old = lab.textContent; lab.textContent = 'Wird vorbereitet …';
  try {
    const plain = await decryptWith(state.key, await fetchBuf(`${f.f}${VER ? `?v=${VER}` : ''}`));
    const url = URL.createObjectURL(new Blob([plain], { type: f.mime }));
    const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    lab.textContent = old;
  } catch { lab.textContent = 'Das hat nicht geklappt, bitte noch einmal'; setTimeout(() => { lab.textContent = old; }, 3500); }
  b.classList.remove('is-busy');
}

boot();
