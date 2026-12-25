// Reisebuch (A4-Magazin, zum Drucken als PDF) für die eigene Reiseplanung aus dem Baukasten.
// Gleicher Look wie die Routen-PDFs (werkzeug/print.mjs), gleiches CSS (druck-css.js).
// Reine Funktion ohne DOM-Zugriff (buchHtml); buchOeffnen öffnet das Buch in einem neuen Tab.
//
//   buchHtml(R, ctx) -> vollständiges HTML-Dokument (String)
//   ctx: { K, V, foto: (name) => ({ src, caption, autor, lizenz, quelle }) | null, base: URL }
//
// Das Buch wird per document.write in einen neuen Tab geschrieben. Dieser Tab erbt die
// Content-Security-Policy der Seite, Inline-Skripte laufen dort nicht. Deshalb verdrahtet
// buchOeffnen den Druckknopf und die Seiten-Verdichtung von außen (buchFit); das Inline-Skript
// im Dokument greift nur dort, wo keine CSP gilt (etwa beim Test mit Chrome headless).
import { esc, S, A, inline, paras, icon, MODES, WD, gmapsSearch, gmapsDir, fmtDate, fmtDateLong, creditLine, normQuellen } from './shared.js?v=f97c3f30';
import { svgMap, legendHtml } from './geo.js?v=f97c3f30';
import { DRUCK_CSS, FIT_CSS, FIT_JS, FONT } from './druck-css.js?v=f97c3f30';
import { stdText } from './bk-logik.js?v=f97c3f30';

const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const toDate = (d) => { const x = d instanceof Date ? d : typeof d === 'string' && d ? new Date(d) : null; return x && !isNaN(x) ? x : null; };
const z2 = (n) => String(n).padStart(2, '0');
const kurz = (d) => `${WD[d.getUTCDay()]}, ${z2(d.getUTCDate())}.${z2(d.getUTCMonth() + 1)}.`;
const naechteText = (n) => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`;
const domain = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];
const istUrl = (u) => typeof u === 'string' && /^https?:\/\/\S+$/i.test(u.trim());
const modeLabel = (art) => (MODES[art] || MODES.auto).label;
// „Tag 4: zug Hội An → Huế“ -> „Tag 4: Zug Hội An → Huế“
const wasText = (s) => S(s).replace(/^(Tag \d+: )(zug|flug|bus|boot|auto|grab|fuss)\b/, (m, a, b) => a + modeLabel(b));
// Ohne Buchungshinweis im Katalog: allgemeiner Weg je Verkehrsmittel
const BUCHEN_STD = { zug: 'online oder am Bahnhof', flug: 'online bei der Airline', bus: 'über die Unterkunft', boot: 'über die Unterkunft oder am Anleger', auto: 'Fahrer über die Unterkunft', grab: 'Grab-App', fuss: '' };

// „15. bis 29. Mai 2027“ bzw. „28. April bis 12. Mai 2027“
function spanne(a, b) {
  if (!a || !b) return '';
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${a.getUTCDate()}. ${MON[a.getUTCMonth()]} ${a.getUTCFullYear()} bis ${b.getUTCDate()}. ${MON[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${a.getUTCDate()}. ${MON[a.getUTCMonth()]} bis ${b.getUTCDate()}. ${MON[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  return `${a.getUTCDate()}. bis ${b.getUTCDate()}. ${MON[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}
function ortName(R, ctx, id) {
  if (!id) return '';
  return R.stationen.find((s) => s.ort === id)?.o?.name || ctx?.K?.orte?.[id]?.name || (ctx?.V && Object.values(ctx.V).map((v) => v.ortById?.[id]?.name).find(Boolean)) || id;
}
function trTitel(t) {
  const ti = S(t.titel);
  return !ti || MODES[ti.toLowerCase()] || ti.toLowerCase() === String(t.art).toLowerCase() ? '' : ti;
}
function trStrecke(R, ctx, t) {
  const ap = (x) => ctx?.K?.flug?.[x]?.name || x;
  if (t.flughafen === 'an') return `Flughafen ${t.apName || ap(R.flug?.an?.flughafen)} → ${ortName(R, ctx, t.nach)}`;
  if (t.flughafen === 'ab') return `${ortName(R, ctx, t.von)} → Flughafen ${t.apName || ap(R.flug?.ab?.flughafen)}`;
  return `${ortName(R, ctx, t.von)} → ${ortName(R, ctx, t.nach)}`;
}
const trMittel = (t) => { const ti = trTitel(t); return ti ? `${modeLabel(t.art)} · ${ti}` : modeLabel(t.art); };
function routeNamen(R) { const n = []; for (const s of R.stationen) { const x = s.o?.name || s.ort; if (n[n.length - 1] !== x) n.push(x); } return n; }

// Pseudo-Variante für svgMap: Stationen in Reihenfolge, Transfers als Route
function kartenV(R, ctx) {
  const orte = [];
  const seen = new Map();
  R.stationen.forEach((s) => {
    const o = s.o || {};
    if (o.lat == null || o.lng == null) return;
    if (seen.has(s.ort)) return; // zweiter Aufenthalt am selben Ort: gleicher Punkt
    const p = { id: s.ort, name: o.name || s.ort, lat: o.lat, lng: o.lng, nr: orte.length + 1, abstecher: false, label: '' };
    seen.set(s.ort, p); orte.push(p);
  });
  const pt = (id) => seen.get(id) || (() => { const k = ctx?.K?.orte?.[id]; return k && k.lat != null ? { id, name: k.name, lat: k.lat, lng: k.lng } : null; })();
  const route = [];
  for (const t of R.transfers) {
    if (t.flughafen) continue;
    const steps = A(t.schritte).length ? t.schritte : [t];
    for (const s of steps) { const a = pt(s.von), b = pt(s.nach); if (a && b) route.push({ von: a, nach: b, art: s.art === 'grab' ? 'auto' : (s.art || 'auto') }); }
  }
  return { id: 'buch', orte, route };
}

// Eckdaten wie in den Routen-PDFs
function eckdaten(R) {
  const cnt = (a) => R.transfers.filter((t) => !t.flughafen && (A(t.schritte).length ? t.schritte.some((s) => s.art === a) : t.art === a)).length;
  return [
    R.naechte && { label: 'Nächte im Land', wert: String(R.naechte) },
    R.stationen.length && { label: 'Orte', wert: String(new Set(R.stationen.map((s) => s.ort)).size) },
    cnt('zug') && { label: 'Zugfahrten', wert: String(cnt('zug')) },
    cnt('flug') && { label: 'Inlandsflüge', wert: String(cnt('flug')) },
    cnt('boot') && { label: 'Bootsfahrten', wert: String(cnt('boot')) },
    cnt('bus') && { label: 'Busfahrten', wert: String(cnt('bus')) },
  ].filter(Boolean).slice(0, 4);
}

const BUCH_CSS = `
.leiste { display: none; }
@media screen {
  body { padding-top: 64px; }
  .leiste { display: flex; position: fixed; top: 0; left: 0; right: 0; z-index: 50; align-items: center; gap: 16px; padding: 12px 22px; background: #0F4C45; color: #EAF2EF; font: 400 14px/1.4 Inter, Helvetica, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .leiste button { font: 600 14px Inter, Helvetica, sans-serif; color: #0F4C45; background: #fff; border: 0; border-radius: 999px; padding: 9px 20px; cursor: pointer; }
  .leiste button:hover { background: #F6E8E1; }
}
@media print { .leiste { display: none !important; } body { padding-top: 0; } }
.tab { width: 100%; border-collapse: collapse; font-size: 8.4pt; margin: 2mm 0 7mm; }
.tab thead { display: table-header-group; }
.tab th { hyphens: manual; -webkit-hyphens: manual; background: #0F4C45; color: #fff; font: 600 6.6pt Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; text-align: left; padding: 5pt 6pt; vertical-align: bottom; }
.tab td { padding: 5pt 6pt; border-bottom: 1px solid #EDE3D1; vertical-align: top; }
.tab tbody tr:nth-child(even) td { background: #FAF6EE; }
.tab tr { break-inside: avoid; }
.tab td b { hyphens: manual; -webkit-hyphens: manual; font: 450 10pt/1.25 Fraunces, Georgia, serif; color: #0F4C45; }
.tab .n { text-align: center; white-space: nowrap; } .tab .d { white-space: nowrap; } .tab .m { color: #6A716D; font-size: 7.8pt; }
.tab .leer { border-bottom: 1px dotted #B9A985; }
.uebersicht h3.sec:first-of-type { margin-top: 2mm; }
.bew { margin-top: 5mm; }
.bew .wort { font: 400 15pt/1.15 Fraunces, Georgia, serif; color: #0F4C45; margin: 0 0 3pt; }
.bew .bt { font-size: 8.2pt; color: #3D4542; }
.noten { list-style: none; margin: 4pt 0 0; padding: 0; }
.noten li { display: grid; grid-template-columns: 19mm 1fr 7mm; align-items: center; gap: 3mm; padding: 2.5pt 0; font-size: 7.8pt; }
.noten .lb { font: 600 6.4pt Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #6A716D; }
.noten .bar { height: 3pt; border-radius: 2pt; background: #EDE3D1; overflow: hidden; }
.noten .bar i { display: block; height: 100%; border-radius: 2pt; background: #1C6B60; }
.noten .w { text-align: right; font: 400 9pt Fraunces, serif; color: #0F4C45; }
.st2 { list-style: none; margin: 6pt 0 4pt; padding: 0; counter-reset: s; }
.st2 li { counter-increment: s; display: grid; grid-template-columns: 7mm 1fr auto; gap: 2mm; align-items: baseline; padding: 4pt 0; border-bottom: 1px solid #EDE3D1; }
.st2 li::before { content: counter(s); width: 5.2mm; height: 5.2mm; border-radius: 50%; background: #0F4C45; color: #fff; font: 700 7pt/5.2mm Inter, sans-serif; text-align: center; }
.st2 b { font: 400 11pt/1.2 Fraunces, Georgia, serif; } .st2 span { font-size: 7.8pt; color: #6A716D; text-align: right; }
.flugbox h4 { margin-top: 0; } .flugbox .fz { font: 400 10.5pt/1.3 Fraunces, Georgia, serif; color: #0F4C45; margin-bottom: 4pt; }
.frei { color: #6A716D; font-style: italic; }
`;

const KNOPF_JS = `(function () { var b = document.getElementById('drucken'); if (b && document.documentElement.getAttribute('data-knopf') !== '1') { document.documentElement.setAttribute('data-knopf', '1'); b.addEventListener('click', function () { window.print(); }); } })();`;

export function buchHtml(R, ctx = {}) {
  const fotoFn = typeof ctx.foto === 'function' ? ctx.foto : () => null;
  const foto = (n) => (n ? fotoFn(n) : null);
  const used = new Set();
  const use = (n) => { if (n && foto(n)) used.add(n); return n; };
  const img = (name, cls = '') => { const f = foto(name); return f ? `<img class="${cls}" src="${esc(f.src)}" alt="">` : `<div class="noimg ${cls}">${icon('lotus')}</div>`; };
  const cr = (name) => { const f = foto(name); const c = f && creditLine(f); return c ? `<span class="credit">Foto: ${esc(c)}</span>` : ''; };
  const bv = ctx.V?.[R.basis?.v] || null;
  const tage = R.tage || [];
  const d0 = toDate(tage[0]?.datum), dn = toDate(tage[tage.length - 1]?.datum);
  const namen = routeNamen(R);
  const stFoto = (s) => S(s?.o?.foto) || S(ctx.K?.orte?.[s?.ort]?.foto) || '';

  // Titelfoto: Basis-Variante, sonst erste Station, sonst erster Tag mit Foto
  const heroName = [S(bv?.foto), ...R.stationen.map(stFoto), ...tage.map((t) => S(t.foto))].find((n) => n && foto(n)) || '';
  use(heroName);

  let h = `<div class="leiste" id="druckleiste"><button type="button" id="drucken">Als PDF speichern</button><span>Im Druckfenster „Als PDF sichern“ wählen.</span></div>`;

  // 1. Titel
  const unter = [namen.length > 1 ? `Von ${namen[0]} bis ${namen[namen.length - 1]}` : namen[0] || '', spanne(d0, dn)].filter(Boolean).join(' · ');
  h += `<section class="cover full">${img(heroName, 'bleed')}<div class="cover-shade"></div>
    <div class="cover-top">Vietnam · Mai 2027</div>
    <div class="cover-bottom">${bv ? `<p class="eb light">Auf Grundlage von Variante ${esc(bv.buchstabe)}</p>` : ''}<h1>${esc(S(R.titel) || 'Unsere Vietnamreise')}</h1>${unter ? `<p class="cover-sub">${esc(unter)}</p>` : ''}<p class="cover-for">Eure Reiseplanung</p></div>${cr(heroName)}</section>`;

  // 2. Auf einen Blick
  const kv = kartenV(R, ctx);
  const eck = eckdaten(R);
  const f = R.flug || {}, e = f.empfehlung;
  const apN = (id) => ctx.K?.flug?.[id]?.name || id || '';
  let flug = '';
  if (f.gebucht) {
    const zeile = (lbl, x) => (x?.flughafen ? `<p class="fz">${lbl}: ${esc(apN(x.flughafen))}${toDate(x.datum) ? `, ${esc(fmtDate(toDate(x.datum)))}` : ''}${S(x.zeit) ? `, ${esc(S(x.zeit))} Uhr` : ''}</p>` : '');
    flug = `<div class="box flugbox"><h4>Eure Flüge</h4>${zeile('Ankunft', f.an)}${zeile('Rückflug ab', f.ab)}</div>`;
  } else if (e) {
    flug = `<div class="box flugbox"><h4>Flug-Empfehlung</h4><p class="fz">${e.art === 'gabel' ? `Gabelflug: hin nach ${esc(e.anName || apN(e.an))}, zurück ab ${esc(e.abName || apN(e.ab))}` : `Hin und zurück über ${esc(e.anName || apN(e.an))}`}</p>${paras(e.text)}</div>`;
  }
  const P = R.pruefung;
  const bew = P?.gesamt?.wort ? `<div class="bew"><h4>Bewertung</h4><p class="wort">${esc(P.gesamt.wort)}</p>${P.gesamt.text ? `<p class="bt">${esc(P.gesamt.text)}</p>` : ''}${A(P.noten).length ? `<ul class="noten">${P.noten.map((n) => `<li><span class="lb">${esc(n.label)}</span><span class="bar"><i style="width:${Math.max(2, Math.min(100, +n.wert || 0))}%"></i></span><span class="w">${esc(String(n.wert))}</span></li>`).join('')}</ul>` : ''}</div>` : '';
  h += `<section class="blick"><p class="eb">Auf einen Blick</p><h2>${esc(S(R.titel) || 'Eure Reise')}</h2>
    <div class="blick-grid"><div>${namen.length ? `<p class="lead">${esc(namen.join(' → '))}</p>` : ''}
      ${eck.length ? `<div class="eck">${eck.map((x) => `<div><b>${esc(x.wert)}</b><span>${esc(x.label)}</span></div>`).join('')}</div>` : ''}
      <h4>Stationen</h4><ol class="st2">${R.stationen.map((s) => { const a = toDate(s.checkin), b = toDate(s.checkout); return `<li><b>${esc(s.o?.name || s.ort)}</b><span>${esc(naechteText(s.naechte))}<br>${a && b ? `${esc(kurz(a))} bis ${esc(kurz(b))}` : `Tag ${s.ankunftTag} bis ${s.abreiseTag}`}</span></li>`; }).join('')}</ol>
      ${flug}
    </div><div class="mapcol">${kv.orte.length ? svgMap(kv, { aspect: 0.74, width: 620, fontScale: 1.25, uid: 'pbuch' }) + legendHtml(kv) : ''}${bew}</div></div></section>`;

  // 3. Unterkünfte, Wege, Buchungen
  const trBuchen = (t) => [S(t.buchen) ? inline(t.buchen) : '', istUrl(t.url) ? `<a href="${esc(t.url)}">${esc(domain(t.url))}</a>` : ''].filter(Boolean).join('<br>') || (t.flughafen ? 'Grab-App oder über die Unterkunft' : esc(BUCHEN_STD[t.art] ?? ''));
  h += `<section class="uebersicht"><p class="eb">Zum Buchen</p><h2>Unterkünfte und Wege</h2>
    <h3 class="sec">Unterkünfte</h3>
    <table class="tab"><thead><tr><th>Ort</th><th>Check-in</th><th>Check-out</th><th>Nächte</th><th>Schön wohnen</th><th>Gebucht</th></tr></thead><tbody>${R.stationen.map((s) => { const a = toDate(s.checkin), b = toDate(s.checkout); return `<tr><td><b>${esc(s.o?.name || s.ort)}</b></td><td class="d">${a ? esc(kurz(a)) : `Tag ${s.ankunftTag}`}</td><td class="d">${b ? esc(kurz(b)) : `Tag ${s.abreiseTag}`}</td><td class="n">${s.naechte}</td><td>${inline(s.o?.wohnen || '')}</td><td class="leer" style="width:24mm"></td></tr>`; }).join('')}</tbody></table>
    <h3 class="sec">Wege und Transfers</h3>
    <table class="tab"><thead><tr><th>Tag</th><th>Datum</th><th>Strecke</th><th>Verkehrsmittel</th><th>Dauer</th><th>Buchen</th></tr></thead><tbody>${R.transfers.map((t) => { const d = toDate(t.datum); return `<tr><td class="n">${t.tag}</td><td class="d">${d ? esc(kurz(d)) : ''}</td><td><b>${esc(trStrecke(R, ctx, t))}</b></td><td>${esc(trMittel(t))}</td><td class="d">${esc(stdText(t.dauer_min))}</td><td class="m">${trBuchen(t)}</td></tr>`; }).join('')}</tbody></table></section>`;
  if (A(R.buchen).length) {
    h += `<section class="vorab"><p class="eb">Vor der Reise</p><h2>Vorab buchen</h2><p class="lead">Das meiste bucht ihr entspannt vor Ort. Diese Dinge lohnt es, vorher festzumachen.</p>
      <ul class="checks">${R.buchen.map((b) => `<li><span class="box2"></span><div><b>${esc(wasText(b.was))}</b><br><span>${esc([b.wann, b.wo].filter(Boolean).join(' · '))}</span>${istUrl(b.url) ? ` · <a href="${esc(b.url)}">${esc(domain(b.url))}</a>` : ''}</div></li>`).join('')}</ul></section>`;
  }

  // 4./5. Ortsseiten und Tagesseiten
  const ortSeite = new Set();
  let prevFoto = '';
  const stByUid = Object.fromEntries(R.stationen.map((s) => [s.uid, s]));
  for (const t of tage) {
    const st = t.stUid ? stByUid[t.stUid] : null;
    if (t.typ === 'abflug' && !t.items.length && !S(t.notiz)) continue;
    if (st && !ortSeite.has(st.ort) && t.typ !== 'abreise') {
      ortSeite.add(st.ort);
      const o = st.o || {};
      const of = use(stFoto(st));
      prevFoto = foto(of) ? of : prevFoto;
      const a = toDate(st.checkin), b = toDate(st.checkout);
      const nr = R.stationen.indexOf(st) + 1;
      h += `<section class="ort full"><div class="ort-img">${img(of, 'bleed')}${cr(of)}</div><div class="ort-text"><p class="eb">Station ${nr} · ${esc(naechteText(st.naechte))}${a && b ? ` · ${esc(kurz(a))} bis ${esc(kurz(b))}` : ''}</p><h2>${esc(o.name || st.ort)}</h2><div class="ort-cols">${paras(o.text || o.kurz)}${o.wohnen ? `<p class="wohnen"><b>Schön wohnen:</b> ${inline(o.wohnen)}</p>` : ''}</div></div></section>`;
    }
    const vt = t.vtag || null;
    const eigen = S(t.foto);
    let fn = eigen && foto(eigen) ? eigen : '';
    if (!fn) { const s = stFoto(st); if (s && foto(s) && s !== prevFoto) fn = s; }
    if (fn === prevFoto) fn = '';
    if (fn) { use(fn); prevFoto = fn; }
    const d = toDate(t.datum);
    const wd = d ? WD[d.getUTCDay()] : '';
    const items = A(t.items);
    const dir = gmapsDir(items.map((x) => x.ort).filter((x) => x && (x.gmaps || x.lat != null)));
    const tr = t.transfer;
    const side = [
      tr ? `<div class="box"><h4>Unterwegs</h4>${(() => { const m = MODES[tr.art] || MODES.auto; const steps = A(tr.schritte); return `<div class="mv"><p class="mvh" style="color:${m.color}">${icon(m.icon)} ${esc(m.label)}${tr.dauer_min ? ` · ${esc(stdText(tr.dauer_min))}` : ''}${tr.selbst === false ? ' · mit Anbieter' : ''}</p><p class="mvt"><b>${esc(trStrecke(R, ctx, tr))}</b></p>${trTitel(tr) ? `<p>${esc(trTitel(tr))}</p>` : ''}${paras(tr.text)}${steps.length ? `<ul class="fl">${steps.map((s) => `<li>${esc(modeLabel(s.art))}: ${esc(ortName(R, ctx, s.von))} → ${esc(ortName(R, ctx, s.nach))}, ${esc(stdText(s.dauer_min))}</li>`).join('')}</ul>` : ''}${S(tr.buchen) ? `<p><i>Buchen:</i> ${inline(tr.buchen)}</p>` : ''}${istUrl(tr.url) ? `<p class="links"><a href="${esc(tr.url)}">${esc(domain(tr.url))}</a></p>` : ''}</div>`; })()}</div>` : '',
      A(vt?.essen).length ? `<div class="box"><h4>Essen und Trinken</h4>${vt.essen.map((x) => `<p><a href="${esc(gmapsSearch(x))}"><b>${esc(x.name)}</b></a>${x.was ? `<br>${inline(x.was)}` : ''}</p>`).join('')}</div>` : '',
      S(t.notiz) ? `<div class="box note"><h4>Eure Notiz</h4>${paras(t.notiz)}</div>` : '',
    ].join('');
    const gzw = A(vt?.gut_zu_wissen).map(S).filter(Boolean);
    const gz = gzw.length ? `<div class="box note gz"><h4>Gut zu wissen</h4><ul class="fl">${gzw.map((x) => `<li>${inline(x)}</li>`).join('')}</ul></div>` : '';
    const prog = items.map((x) => {
      const zeit = S(x.zeit) || (x.typ !== 'v' && x.dauer_min ? stdText(x.dauer_min) : '');
      const extra = [
        x.typ === 'akt' && x.anfahrt_min ? `<p class="pl">Anfahrt ${esc(stdText(x.anfahrt_min))}${x.wie ? `, ${esc(x.wie)}` : ''}</p>` : '',
        x.akt && !x.akt.selbst && S(x.akt.wie_organisieren) ? `<p><i>So organisiert ihr es:</i> ${inline(x.akt.wie_organisieren)}</p>` : '',
        S(x.tipp) ? `<p class="tipp"><b>Tipp:</b> ${inline(x.tipp)}</p>` : '',
        x.akt && S(x.akt.bitte_pruefen) ? `<p class="tipp"><b>Bitte prüfen:</b> ${inline(x.akt.bitte_pruefen)}</p>` : '',
        x.ort && gmapsSearch(x.ort) ? `<p class="pl"><a href="${esc(gmapsSearch(x.ort))}">${icon('pin')} ${esc(x.ort.name || 'Karte')}</a></p>` : '',
      ].join('');
      return `<li><span class="z">${esc(zeit)}</span><div><h3>${x.highlight ? '<span style="color:#B8862F">★</span> ' : ''}${esc(S(x.titel) || 'Programmpunkt')}</h3>${paras(x.text)}${extra}</div></li>`;
    }).join('');
    const ein = vt && S(vt.einleitung) && !t.angepasst ? paras(vt.einleitung).replace('<p>', '<p class="lead">') : '';
    const leer = !items.length ? `<p class="frei">${t.typ === 'voll' ? 'Heute ohne festes Programm: Zeit zum Bummeln, Baden oder Ausruhen.' : t.typ === 'abflug' ? 'Langstreckenflug nach Vietnam, meist mit einem Umstieg.' : 'Noch kein Programm geplant.'}</p>` : '';
    const num = `<small>${esc(wd || (t.typ === 'abreise' ? 'Abreise' : 'Tag'))}</small>Tag ${t.nr}`;
    h += `<section class="tag">${fn ? `<div class="tag-img">${img(fn)}<div class="tag-num">${num}</div>${cr(fn)}</div>` : `<div class="tag-num plain">${num}</div>`}
      <p class="eb">${esc(t.typ === 'abflug' ? 'Abflug' : t.oname || '')}${d ? ` · ${esc(fmtDateLong(d))}` : ''}</p><h2>${esc(S(t.titel) || `Tag ${t.nr}`)}</h2>
      ${ein}
      <div class="tag-grid${side ? '' : ' one'}"><div>${prog ? `<ol class="tl">${prog}</ol>` : leer}
        ${gz}${dir ? `<p class="dir"><a href="${esc(dir)}">${icon('route')} Tagesroute in Google Maps öffnen</a></p>` : ''}</div>${side ? `<aside>${side}</aside>` : ''}</div></section>`;
  }

  // 6. Quellen und Bildnachweis
  const seen = new Set();
  const q = [...A(bv?.quellen), ...normQuellen(ctx.K?.quellen)].filter((x) => { const k = x.url || x.titel; if (!k || seen.has(k)) return false; seen.add(k); return true; });
  h += `<section class="anhang"><p class="eb">Anhang</p><h2>Quellen</h2><p class="small">Stand Dezember 2026. Fahrpläne, Öffnungszeiten und Einreiseregeln ändern sich; bitte vor der Reise kurz prüfen.</p>${q.length ? `<ol class="src">${q.map((x) => `<li>${x.url ? `<a href="${esc(x.url)}">${esc(x.titel || x.url)}</a>` : esc(x.titel)}${x.abgerufen ? `, abgerufen ${esc(x.abgerufen)}` : ''}</li>`).join('')}</ol>` : ''}
    ${used.size ? `<h2 class="mt">Bildnachweis</h2><ol class="src">${[...used].map((n) => { const fo = foto(n); return fo ? `<li>${esc(fo.caption || n)}${creditLine(fo) ? ` · ${esc(creditLine(fo))}` : ''}${istUrl(fo.url) ? ` · <a href="${esc(fo.url)}">Quelle</a>` : ''}</li>` : ''; }).join('')}</ol>` : ''}
    <p class="small mt">Karte: eigene vereinfachte Zeichnung, keine exakte Grenzdarstellung.</p></section>`;
  h += `<section class="back full"><div class="back-in"><div class="seal big">${icon('lotus')}</div><p class="viet">Chúc thượng lộ bình an</p><p class="gute">Gute Reise!</p><p class="small light">Vietnam · Mai 2027</p></div></section>`;

  const base = S(ctx.base) ? `<base href="${esc(ctx.base)}">` : '';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">${base}<title>${esc(S(R.titel) || 'Eure Reiseplanung')} · Vietnam · Mai 2027</title><link rel="stylesheet" href="${FONT}"><style>${DRUCK_CSS}${FIT_CSS}${BUCH_CSS}</style></head><body>${h}<script>document.documentElement.setAttribute('data-fit', '1');${FIT_JS}${KNOPF_JS}</script></body></html>`;
}

// Seiten, die knapp über eine Seite laufen, verdichten (wie FIT_JS, aber von außen aufrufbar)
export function buchFit(doc) {
  const P = 261 * 96 / 25.4 * 0.965;
  doc.querySelectorAll('section.tag, section.blick, section.anhang').forEach((s) => {
    const n = s.classList.contains('tag') ? 3 : 2;
    const pages = Math.ceil(s.offsetHeight / P);
    if (pages < 2) return;
    const rest = s.offsetHeight - (pages - 1) * P;
    if (rest > P * 0.4) return;
    for (let l = 1; l <= n; l++) { s.classList.remove(`d${l - 1}`); s.classList.add(`d${l}`); if (Math.ceil(s.offsetHeight / P) < pages) return; }
    s.classList.remove(`d${n}`);
  });
}

// Buch in einem neuen Tab öffnen (im Klick-Handler aufrufen, sonst blockt der Browser das Fenster)
export function buchOeffnen(R, ctx = {}) {
  const w = window.open('', '_blank');
  if (!w) return null;
  const d = w.document;
  d.open(); d.write(buchHtml(R, ctx)); d.close();
  const root = d.documentElement;
  // Druckknopf (Inline-Skript ist durch die CSP der Seite blockiert)
  if (root.getAttribute('data-knopf') !== '1') {
    root.setAttribute('data-knopf', '1');
    d.getElementById('drucken')?.addEventListener('click', () => w.print());
  }
  // Seiten verdichten, sobald die Schriften da sind
  const fertig = d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve();
  if (root.getAttribute('data-fit') !== '1') { root.setAttribute('data-fit', '1'); fertig.then(() => buchFit(d)); }
  return w;
}
