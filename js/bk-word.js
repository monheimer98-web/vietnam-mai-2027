// Word-Export (.docx) für die eigene Reiseplanung aus dem Baukasten.
// Ohne Abhängigkeiten, läuft im Browser und in Node. Grundlage ist das berechnete
// Reiseobjekt R aus bk-logik.js (berechne). Jede Funktion liefert eine Uint8Array.
//
//   wordGesamt(R, ctx)       Hauptdokument: Überblick, Flüge, Unterkünfte, Wege, Buchungen, Tag für Tag
//   wordUnterkuenfte(R, ctx) Unterkünfte mit Feldern zum Ausfüllen
//   wordTransfers(R, ctx)    Flüge und Transfers
//   wordBuchungen(R, ctx)    Buchungsplanung als Checkliste
//   wordTage(R, ctx)         Tagesplan als Tabelle
//
// ctx: { K, V, basisTitel }  K = Katalog, V = normalisierte Varianten (id -> v)
//
// Echte Formatvorlagen (Überschrift 1–3, Standard), echte Tabellen und Aufzählungen,
// klickbare Links, Seitenzahlen, A4, Deutsch. Öffnet sich in Word, Pages und LibreOffice.
import { S, A, MODES, WD, fmtDate, gmapsSearch } from './shared.js?v=f97c3f30';
import { zip } from './xlsx.js?v=f97c3f30';
import { stdText } from './bk-logik.js?v=f97c3f30';

// ---------- Farben und Maße ----------
const JADE = '0F4C45', JADE2 = '1C6B60', LACK = 'B3262E', INK = '1F2422', GREY = '6A716D', ZEBRA = 'F4EDE0', LINIE = 'D9CFBC', TIPP = '5B2B33';
const BREITE = 9638; // A4 (11906) minus 2 × 2 cm Rand, in Twips

// ---------- Hilfen für Daten ----------
const toDate = (d) => (d instanceof Date ? d : typeof d === 'string' && d ? new Date(d) : null);
const datumText = (d) => { const x = toDate(d); return x && !isNaN(x) ? fmtDate(x) : ''; };
const kurzDatum = (d) => { const x = toDate(d); return x && !isNaN(x) ? `${String(x.getUTCDate()).padStart(2, '0')}.${String(x.getUTCMonth() + 1).padStart(2, '0')}.` : ''; };
const naechteText = (n) => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`;
const domain = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];
const istUrl = (u) => typeof u === 'string' && /^https?:\/\/\S+$/i.test(u.trim());

function ortName(R, ctx, id) {
  if (!id) return '';
  return R.stationen.find((s) => s.ort === id)?.o?.name || ctx?.K?.orte?.[id]?.name || ctx?.V && Object.values(ctx.V).map((v) => v.ortById?.[id]?.name).find(Boolean) || id;
}
const apName = (ctx, id, fallback) => ctx?.K?.flug?.[id]?.name || fallback || id || '';
export function routeText(R) {
  const n = []; for (const s of R.stationen) { const x = s.o?.name || s.ort; if (n[n.length - 1] !== x) n.push(x); }
  return n.join(' → ');
}
function reiseDaten(R) {
  const t0 = R.tage[0], tn = R.tage[R.tage.length - 1];
  const a = datumText(t0?.datum), b = datumText(tn?.datum);
  const teile = [];
  if (a && b) teile.push(`${a} bis ${b}`);
  if (R.naechte) teile.push(`${R.naechte} Nächte im Land`);
  if (R.stationen.length) teile.push(`${R.stationen.length} ${R.stationen.length === 1 ? 'Station' : 'Stationen'}`);
  if (!a) teile.push('Reisedatum noch offen');
  return teile.join(' · ');
}
function tagKopf(t) {
  const d = datumText(t.datum);
  const ort = t.typ === 'abflug' ? 'Abflug' : t.oname || '';
  return [`Tag ${t.nr}`, d, ort].filter(Boolean).join(' · ');
}
// Verkehrsmittel einer Strecke
const modeLabel = (art) => (MODES[art] || MODES.auto).label;
function trTitel(t) {
  const ti = S(t.titel);
  if (!ti || MODES[ti.toLowerCase()] || ti.toLowerCase() === String(t.art).toLowerCase()) return '';
  return ti;
}
function trStrecke(R, ctx, t) {
  if (t.flughafen === 'an') return `Flughafen ${t.apName || apName(ctx, R.flug?.an?.flughafen)} → ${ortName(R, ctx, t.nach)}`;
  if (t.flughafen === 'ab') return `${ortName(R, ctx, t.von)} → Flughafen ${t.apName || apName(ctx, R.flug?.ab?.flughafen)}`;
  return `${ortName(R, ctx, t.von)} → ${ortName(R, ctx, t.nach)}`;
}
function trMittel(t) {
  const ti = trTitel(t);
  return ti ? `${modeLabel(t.art)} · ${ti}` : modeLabel(t.art);
}
const trTagDatum = (t) => [datumText(t.datum)].filter(Boolean).join('');
// „Tag 4: zug Hội An → Huế“ -> „Tag 4: Zug Hội An → Huế“
export const wasText = (s) => S(s).replace(/^(Tag \d+: )(zug|flug|bus|boot|auto|grab|fuss)\b/, (m, a, b) => a + modeLabel(b));
// Ohne Buchungshinweis im Katalog: allgemeiner Weg je Verkehrsmittel
const BUCHEN_STD = { zug: 'online oder am Bahnhof', flug: 'online bei der Airline', bus: 'über die Unterkunft', boot: 'über die Unterkunft oder am Anleger', auto: 'Fahrer über die Unterkunft', grab: 'Grab-App', fuss: '' };

// ---------- XML-Bausteine ----------
const xe = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// Dokument-Zustand: Links (Hyperlink-Beziehungen) und laufende IDs
function neuesDok(titel) {
  const links = [];
  let sdt = 1000;
  return {
    titel, body: [],
    link(url) { let i = links.indexOf(url); if (i < 0) { links.push(url); i = links.length - 1; } return `rIdL${i + 1}`; },
    links, nextSdt: () => ++sdt,
    add(...xs) { for (const x of xs) if (x) this.body.push(x); },
  };
}

// Laufeigenschaften in Schema-Reihenfolge
function rpr(o = {}) {
  let s = '';
  if (o.style) s += `<w:rStyle w:val="${o.style}"/>`;
  if (o.font) s += `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:eastAsia="${o.font}" w:cs="${o.font}"/>`;
  if (o.b) s += '<w:b/><w:bCs/>';
  if (o.i) s += '<w:i/><w:iCs/>';
  if (o.color) s += `<w:color w:val="${o.color}"/>`;
  if (o.sz) s += `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>`;
  return s ? `<w:rPr>${s}</w:rPr>` : '';
}
function run(text, o = {}) {
  const s = String(text ?? '');
  if (!s) return '';
  const pr = rpr(o);
  return s.split('\n').map((line, i) => `<w:r>${pr}${i ? '<w:br/>' : ''}${line ? `<w:t xml:space="preserve">${xe(line)}</w:t>` : ''}</w:r>`).join('');
}
function hlink(D, url, text, o = {}) {
  if (!istUrl(url)) return run(text, o);
  return `<w:hyperlink r:id="${D.link(url.trim())}" w:history="1">${run(text || url, { ...o, style: 'Hyperlink' })}</w:hyperlink>`;
}
// Text mit **fett** und [Text](https://…) in Läufe zerlegen
function inl(D, s, o = {}) {
  const t = S(s);
  if (!t) return '';
  const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let out = '', last = 0, m;
  while ((m = re.exec(t))) {
    out += run(t.slice(last, m.index), o);
    out += m[1] ? hlink(D, m[2], m[1], o) : run(m[3], { ...o, b: true });
    last = re.lastIndex;
  }
  return out + run(t.slice(last), o);
}
// Absatz; Eigenschaften in Schema-Reihenfolge
function para(content, o = {}) {
  let p = '';
  if (o.style) p += `<w:pStyle w:val="${o.style}"/>`;
  if (o.keepNext) p += '<w:keepNext/>';
  if (o.keepLines) p += '<w:keepLines/>';
  if (o.pageBreak) p += '<w:pageBreakBefore/>';
  if (o.num != null) p += `<w:numPr><w:ilvl w:val="${o.lvl || 0}"/><w:numId w:val="${o.num}"/></w:numPr>`;
  if (o.linie) p += `<w:pBdr><w:top w:val="single" w:sz="6" w:space="8" w:color="${LINIE}"/></w:pBdr>`;
  if (o.spacing) p += `<w:spacing ${o.spacing}/>`;
  if (o.ind) p += `<w:ind ${o.ind}/>`;
  if (o.jc) p += `<w:jc w:val="${o.jc}"/>`;
  return `<w:p>${p ? `<w:pPr>${p}</w:pPr>` : ''}${content || ''}</w:p>`;
}
// Mehrere Absätze aus einem Text (Leerzeile trennt)
function paras(D, s, po = {}, ro = {}) {
  const t = S(s);
  if (!t) return '';
  return t.split(/\n\s*\n/).map((x) => para(inl(D, x, ro), po)).join('');
}
const h1 = (t, o = {}) => para(run(t), { style: 'Heading1', ...o });
const h2 = (t, o = {}) => para(run(t), { style: 'Heading2', ...o });
const h3 = (t, o = {}) => para(run(t), { style: 'Heading3', ...o });
const bullet = (content, lvl = 0, o = {}) => para(content, { style: 'ListParagraph', num: 1, lvl, ...o });
// Fortsetzung eines Aufzählungspunkts (gleiche Einrückung, ohne Punkt)
const weiter = (content, style = 'Listenfortsetzung') => para(content, { style });

// Ankreuzkästchen (Word: anklickbar; sonst als ☐ sichtbar)
function kaestchen(D) {
  const f = '<w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/><w:color w:val="1C6B60"/><w:sz w:val="24"/></w:rPr>';
  return `<w:sdt><w:sdtPr>${f}<w:id w:val="${D.nextSdt()}"/><w14:checkbox><w14:checked w14:val="0"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r>${f}<w:t>\u2610</w:t></w:r></w:sdtContent></w:sdt>`;
}

// ---------- Tabellen ----------
// cell: string (mit Inline-Auszeichnung) | { xml: '<w:p>…' } | { runs: '<w:r>…' } | null
function zelle(D, c, w, { kopf = false, fill = null } = {}) {
  let inner;
  if (c && typeof c === 'object' && c.xml) inner = c.xml;
  else if (c && typeof c === 'object' && c.runs != null) inner = para(c.runs, { style: kopf ? 'Tabellenkopf' : 'Tabellentext' });
  else {
    const t = S(c);
    inner = t ? t.split(/\n\s*\n/).map((x) => para(kopf ? run(x) : inl(D, x), { style: kopf ? 'Tabellenkopf' : 'Tabellentext' })).join('') : para('', { style: kopf ? 'Tabellenkopf' : 'Tabellentext' });
  }
  const shd = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
  return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shd}</w:tcPr>${inner}</w:tc>`;
}
function tabelle(D, { cols, head, rows, zebra = true, kopfSpalte = false }) {
  const sum = cols.reduce((s, x) => s + x, 0);
  const W = cols.map((x) => Math.round((x / sum) * BREITE));
  W[W.length - 1] += BREITE - W.reduce((s, x) => s + x, 0);
  let x = `<w:tbl><w:tblPr><w:tblStyle w:val="Reisetabelle"/><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="${head ? 1 : 0}" w:lastRow="0" w:firstColumn="${kopfSpalte ? 1 : 0}" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>`;
  x += `<w:tblGrid>${W.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  if (head) x += `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${head.map((h, i) => zelle(D, h, W[i], { kopf: true, fill: JADE })).join('')}</w:tr>`;
  rows.forEach((r, ri) => {
    const fill = zebra && ri % 2 === 1 ? ZEBRA : null;
    x += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => zelle(D, c, W[i], { fill: kopfSpalte && i === 0 ? ZEBRA : fill })).join('')}</w:tr>`;
  });
  return `${x}</w:tbl>${para('', { style: 'Abstand' })}`;
}
const linkZelle = (D, url, label) => ({ runs: hlink(D, url, label || domain(url)) });
const zText = (D, s, o = {}) => para(inl(D, s, o), { style: 'Tabellentext' });

// ---------- Inhaltsbausteine ----------
function kopfBlock(D, R, ctx, titel, untertitel) {
  D.add(para(run(titel), { style: 'Title' }));
  if (untertitel) D.add(para(run(untertitel), { style: 'Subtitle' }));
  const meta = reiseDaten(R);
  if (meta) D.add(para(run(meta, { b: true, color: JADE }), { style: 'Meta' }));
  const basis = S(ctx?.basisTitel) || S(R.basis?.titel);
  if (basis) D.add(para(run(`Grundlage: ${basis}`), { style: 'Meta' }));
}

function abschnittUeberblick(D, R, ctx) {
  D.add(h1('Überblick'));
  const route = routeText(R);
  if (route) D.add(para(run('Route: ', { b: true }) + run(route)));
  D.add(tabelle(D, {
    cols: [6, 22, 12, 30, 30],
    head: ['Nr.', 'Ort', 'Nächte', 'Ankunft', 'Abreise'],
    rows: R.stationen.map((s, i) => [String(i + 1), { runs: run(s.o?.name || s.ort, { b: true }) }, String(s.naechte), datumText(s.checkin) || `Tag ${s.ankunftTag}`, datumText(s.checkout) || `Tag ${s.abreiseTag}`]),
  }));
  const P = R.pruefung;
  if (P?.gesamt?.wort) {
    D.add(h3('Bewertung'));
    D.add(para(run(`${P.gesamt.wort}. `, { b: true, color: JADE }) + run(P.gesamt.text || '')));
    if (P.noten?.length) for (const n of P.noten) D.add(bullet(run(`${n.label}: `, { b: true }) + run(`${n.wert} von 100`) + (n.text ? run(` · ${n.text}`, { color: GREY }) : '')));
    const hinweise = A(P.punkte).filter((x) => x.stufe !== 'gut');
    if (hinweise.length) {
      D.add(h3('Hinweise zur Planung'));
      for (const x of hinweise) D.add(bullet(run(`${x.titel}${/[.:!?]$/.test(x.titel) ? '' : '.'} `, { b: true }) + run(x.text || '')));
    }
  }
}

function abschnittFluege(D, R, ctx, H = h1) {
  D.add(H('Flüge'));
  const f = R.flug || {};
  const e = f.empfehlung;
  if (f.gebucht) {
    D.add(para(run('Eure eingetragenen Flüge:')));
    D.add(tabelle(D, {
      cols: [18, 30, 30, 22],
      head: ['Richtung', 'Flughafen', 'Datum', 'Uhrzeit'],
      rows: [
        ['Ankunft in Vietnam', apName(ctx, f.an?.flughafen), datumText(f.an?.datum) || S(f.an?.datum), S(f.an?.zeit)],
        ['Abflug aus Vietnam', apName(ctx, f.ab?.flughafen), datumText(f.ab?.datum) || S(f.ab?.datum), S(f.ab?.zeit)],
      ],
    }));
  } else if (e) {
    const kopf = e.art === 'gabel' ? `Empfehlung: Gabelflug, hin nach ${e.anName || apName(ctx, e.an)}, zurück ab ${e.abName || apName(ctx, e.ab)}` : `Empfehlung: Hin- und Rückflug nach ${e.anName || apName(ctx, e.an)}`;
    D.add(para(run(kopf, { b: true, color: JADE })));
    if (e.text) D.add(paras(D, e.text));
    D.add(para(run('Zum Eintragen, sobald gebucht:', { i: true, color: GREY })));
    const hin = datumText(R.tage[0]?.datum), zur = datumText(R.tage[R.tage.length - 1]?.datum);
    D.add(tabelle(D, {
      cols: [16, 26, 20, 19, 19],
      head: ['Flug', 'Strecke', 'Datum', 'Abflug', 'Ankunft'],
      rows: [
        ['Hinflug', `Deutschland → ${e.anName || apName(ctx, e.an)}`, hin ? `${hin} (Vorschlag)` : '', '', ''],
        ['Rückflug', `${e.abName || apName(ctx, e.ab)} → Deutschland`, zur ? `${zur} (Vorschlag)` : '', '', ''],
      ],
    }));
  } else {
    D.add(para(run('Noch keine Flüge geplant.', { i: true, color: GREY })));
  }
}

function tabUnterkuenfte(D, R, ctx) {
  return tabelle(D, {
    cols: [14, 14, 14, 8, 30, 20],
    head: ['Ort', 'Check-in', 'Check-out', 'Nächte', 'Wohn-Tipp', 'Gebucht / Unterkunft'],
    rows: R.stationen.map((s) => [{ runs: run(s.o?.name || s.ort, { b: true }) }, datumText(s.checkin) || `Tag ${s.ankunftTag}`, datumText(s.checkout) || `Tag ${s.abreiseTag}`, String(s.naechte), S(s.o?.wohnen), '']),
  });
}

function trBuchenZelle(D, t) {
  const ps = [];
  if (S(t.buchen)) ps.push(zText(D, t.buchen));
  if (istUrl(t.url)) ps.push(para(hlink(D, t.url, domain(t.url)), { style: 'Tabellentext' }));
  if (!ps.length) ps.push(zText(D, t.flughafen ? 'Grab-App oder über die Unterkunft' : BUCHEN_STD[t.art] ?? ''));
  return { xml: ps.join('') };
}
function tabTransfers(D, R, ctx) {
  return tabelle(D, {
    cols: [7, 15, 25, 19, 11, 23],
    head: ['Tag', 'Datum', 'Strecke', 'Verkehrsmittel', 'Dauer', 'Buchen / Link'],
    rows: R.transfers.map((t) => [String(t.tag), trTagDatum(t), { runs: run(trStrecke(R, ctx, t), { b: true }) }, trMittel(t), stdText(t.dauer_min), trBuchenZelle(D, t)]),
  });
}

function tabBuchungen(D, R) {
  return tabelle(D, {
    cols: [5, 35, 22, 38],
    head: ['', 'Was', 'Wann', 'Wo / Wie'],
    rows: A(R.buchen).map((b) => [
      { runs: kaestchen(D) },
      { runs: inl(D, wasText(b.was), { b: true }) },
      S(b.wann),
      { xml: [S(b.wo) ? zText(D, b.wo) : '', istUrl(b.url) ? para(hlink(D, b.url, domain(b.url)), { style: 'Tabellentext' }) : ''].join('') || zText(D, '') },
    ]),
  });
}

// Ein Programmpunkt als Aufzählung mit Fortsetzungsabsätzen
function programmPunkt(D, it, kurz = false) {
  const zeit = S(it.zeit);
  let kopf = '';
  if (zeit) kopf += run(`${zeit}  `, { b: true, color: JADE2 });
  if (it.highlight) kopf += run('★ ', { b: true, color: 'B8862F' });
  kopf += run(S(it.titel) || 'Programmpunkt', { b: true });
  if (!zeit && it.typ !== 'v' && it.dauer_min) kopf += run(`  (${stdText(it.dauer_min)})`, { color: GREY });
  const out = [bullet(kopf, 0, { keepNext: !kurz && !!(S(it.text) || S(it.tipp)) })];
  if (kurz) return out.join('');
  if (S(it.text)) out.push(S(it.text).split(/\n\s*\n/).map((x) => weiter(inl(D, x))).join(''));
  if (it.typ === 'akt' && it.anfahrt_min) out.push(weiter(run('Anfahrt: ', { b: true }) + run(`${stdText(it.anfahrt_min)}${it.wie ? `, ${it.wie}` : ''}`)));
  if (it.akt && !it.akt.selbst && S(it.akt.wie_organisieren)) out.push(weiter(run('So organisiert ihr es: ', { b: true }) + inl(D, it.akt.wie_organisieren)));
  if (S(it.tipp)) out.push(weiter(run('Tipp: ', { b: true }) + inl(D, it.tipp), 'Tipp'));
  if (it.akt && S(it.akt.bitte_pruefen)) out.push(weiter(run('Bitte prüfen: ', { b: true }) + inl(D, it.akt.bitte_pruefen), 'Tipp'));
  const ort = it.ort;
  const u = ort ? gmapsSearch(ort) : '';
  if (u) out.push(weiter(run('Karte: ', { color: GREY }) + hlink(D, u, S(ort.name) || 'Google Maps'), 'Listenfortsetzung'));
  return out.join('');
}

function tagAbschnitt(D, R, ctx, t, { linie = true } = {}) {
  D.add(h2(tagKopf(t), { linie }));
  D.add(para(run(S(t.titel)), { style: 'Tagestitel' }));
  if (t.transfer) {
    const tr = t.transfer;
    D.add(para(run('Unterwegs: ', { b: true }) + run(`${trMittel(tr)}, ${trStrecke(R, ctx, tr)}, ${stdText(tr.dauer_min)}`), { style: 'Hinweis', keepNext: true }));
  }
  const vt = t.vtag;
  if (vt && S(vt.einleitung) && !t.angepasst) D.add(paras(D, vt.einleitung, { style: 'Einleitung' }));
  if (t.items.length) for (const it of t.items) D.add(programmPunkt(D, it));
  else if (t.typ === 'voll') D.add(para(run('Ein freier Tag ohne festes Programm: Zeit zum Bummeln, Baden oder Ausruhen.', { i: true, color: GREY })));
  else if (t.typ === 'abflug') D.add(para(run('Langstreckenflug nach Vietnam, meist mit einem Umstieg.', { i: true, color: GREY })));
  const essen = A(vt?.essen);
  if (essen.length) {
    D.add(h3('Essen und Trinken'));
    for (const e of essen) D.add(bullet(hlink(D, gmapsSearch(e), S(e.name)) + (S(e.was) ? run(': ') + inl(D, e.was) : '')));
  }
  const gzw = A(vt?.gut_zu_wissen).map(S).filter(Boolean);
  if (gzw.length) {
    D.add(h3('Gut zu wissen'));
    for (const g of gzw) D.add(bullet(inl(D, g)));
  }
  if (S(t.notiz)) D.add(para(run('Eure Notiz: ', { b: true }) + inl(D, t.notiz), { style: 'Hinweis' }));
}

// ---------- Paket ----------
function stylesXml() {
  const font = (f) => `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/>`;
  const pstyle = (id, name, { basedOn = 'Normal', next = 'Normal', ui = 10, q = true, ppr = '', rprx = '', hidden = false } = {}) => `<w:style w:type="paragraph" w:customStyle="${/^(Normal|Heading\d|Title|Subtitle|ListParagraph|Footer)$/.test(id) ? 0 : 1}" w:styleId="${id}"><w:name w:val="${name}"/>${basedOn ? `<w:basedOn w:val="${basedOn}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}<w:uiPriority w:val="${ui}"/>${hidden ? '<w:semiHidden/><w:unhideWhenUsed/>' : ''}${q ? '<w:qFormat/>' : ''}${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${rprx ? `<w:rPr>${rprx}</w:rPr>` : ''}</w:style>`;
  const heading = (n, sz, color, before, after, extra = '') => pstyle(`Heading${n}`, `heading ${n}`, { ui: 9, ppr: `<w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="${n - 1}"/>`, rprx: `${font('Georgia')}${extra}<w:color w:val="${color}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` });
  const border = (c) => `<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${c}"/><w:right w:val="nil"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="${c}"/><w:insideV w:val="nil"/>`;
  return `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr>${font('Calibri')}<w:color w:val="${INK}"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="de-DE" w:eastAsia="de-DE" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:widowControl/></w:pPr></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style>
${heading(1, 36, JADE, 360, 140)}
${heading(2, 28, JADE, 300, 60)}
${heading(3, 22, LACK, 200, 60, '<w:b/><w:bCs/>')}
${pstyle('Title', 'Title', { ui: 10, ppr: '<w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/>', rprx: `${font('Georgia')}<w:color w:val="${JADE}"/><w:kern w:val="28"/><w:sz w:val="56"/><w:szCs w:val="56"/>` })}
${pstyle('Subtitle', 'Subtitle', { ui: 11, ppr: '<w:spacing w:after="200"/>', rprx: `${font('Georgia')}<w:i/><w:iCs/><w:color w:val="${GREY}"/><w:sz w:val="28"/><w:szCs w:val="28"/>` })}
${pstyle('Meta', 'Reisedaten', { ui: 12, ppr: '<w:spacing w:after="60"/>', rprx: `<w:color w:val="${GREY}"/>` })}
${pstyle('Tagestitel', 'Tagestitel', { ui: 12, ppr: '<w:keepNext/><w:spacing w:before="0" w:after="120"/>', rprx: `${font('Georgia')}<w:i/><w:iCs/><w:color w:val="${JADE2}"/><w:sz w:val="26"/><w:szCs w:val="26"/>` })}
${pstyle('Einleitung', 'Einleitung', { ui: 12, ppr: '<w:spacing w:after="160"/>', rprx: `<w:i/><w:iCs/><w:color w:val="3D4542"/>` })}
${pstyle('Hinweis', 'Hinweis', { ui: 12, ppr: `<w:pBdr><w:left w:val="single" w:sz="12" w:space="6" w:color="${JADE2}"/></w:pBdr><w:spacing w:before="60" w:after="120"/><w:ind w:left="170"/>`, rprx: `<w:color w:val="3D4542"/>` })}
${pstyle('ListParagraph', 'List Paragraph', { ui: 34, ppr: '<w:spacing w:before="120" w:after="40"/><w:ind w:left="425"/>' })}
${pstyle('Listenfortsetzung', 'Listenfortsetzung', { ui: 35, ppr: '<w:spacing w:after="60"/><w:ind w:left="425"/>' })}
${pstyle('Tipp', 'Tipp', { ui: 35, ppr: '<w:shd w:val="clear" w:color="auto" w:fill="F6E1E4"/><w:spacing w:before="40" w:after="80"/><w:ind w:left="425" w:right="113"/>', rprx: `<w:color w:val="${TIPP}"/><w:sz w:val="20"/><w:szCs w:val="20"/>` })}
${pstyle('Tabellentext', 'Tabellentext', { ui: 36, ppr: '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>', rprx: '<w:sz w:val="18"/><w:szCs w:val="18"/>' })}
${pstyle('Tabellenkopf', 'Tabellenkopf', { basedOn: 'Tabellentext', next: 'Tabellentext', ui: 36, ppr: '<w:keepNext/>', rprx: '<w:b/><w:bCs/><w:color w:val="FFFFFF"/><w:sz w:val="18"/><w:szCs w:val="18"/>' })}
${pstyle('Abstand', 'Abstand nach Tabelle', { ui: 37, q: false, ppr: '<w:spacing w:before="0" w:after="120" w:line="120" w:lineRule="exact"/>', rprx: '<w:sz w:val="8"/><w:szCs w:val="8"/>' })}
${pstyle('Footer', 'footer', { ui: 99, q: false, hidden: true, ppr: '<w:tabs><w:tab w:val="center" w:pos="4819"/><w:tab w:val="right" w:pos="9638"/></w:tabs><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>', rprx: `<w:color w:val="${GREY}"/><w:sz w:val="16"/><w:szCs w:val="16"/>` })}
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="${JADE2}"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="table" w:customStyle="1" w:styleId="Reisetabelle"><w:name w:val="Reisetabelle"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="40"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders>${border(LINIE)}</w:tblBorders><w:tblCellMar><w:top w:w="57" w:type="dxa"/><w:left w:w="85" w:type="dxa"/><w:bottom w:w="57" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:bCs/><w:color w:val="FFFFFF"/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${JADE}"/></w:tcPr></w:tblStylePr><w:tblStylePr w:type="band2Horz"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${ZEBRA}"/></w:tcPr></w:tblStylePr></w:style>
</w:styles>`;
}
const numberingXml = () => `${XML}<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${[['\u2022', 425, LACK], ['\u2013', 850, GREY], ['\u00B7', 1275, GREY]].map(([c, l, col], i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${c}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${l}" w:hanging="283"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:hint="default"/><w:b/><w:color w:val="${col}"/></w:rPr></w:lvl>`).join('')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
const settingsXml = () => `${XML}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:zoom w:percent="100"/><w:defaultTabStop w:val="709"/><w:autoHyphenation/><w:hyphenationZone w:val="425"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="de-DE"/><w:decimalSymbol w:val=","/><w:listSeparator w:val=";"/></w:settings>`;
const feld = (instr, platz) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${platz}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const footerXml = (titel) => `${XML}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${run(`${titel} · Seite `)}${feld('PAGE', '1')}${run(' von ')}${feld('NUMPAGES', '1')}</w:p></w:ftr>`;

const fontTableXml = () => `${XML}<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="Calibri"><w:altName w:val="Carlito"/><w:panose1 w:val="020F0502020204030204"/><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font><w:font w:name="Georgia"><w:panose1 w:val="02040502050405020303"/><w:charset w:val="00"/><w:family w:val="roman"/><w:pitch w:val="variable"/></w:font><w:font w:name="MS Gothic"><w:charset w:val="80"/><w:family w:val="modern"/><w:pitch w:val="fixed"/></w:font></w:fonts>`;

function paket(D) {
  const titel = D.titel;
  const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="510" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>';
  const doc = `${XML}<w:document ${NS}><w:body>${D.body.join('')}${sect}</w:body></w:document>`;
  const rels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>${D.links.map((u, i) => `<Relationship Id="rIdL${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xe(u)}" TargetMode="External"/>`).join('')}</Relationships>`;
  const jetzt = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const files = [
    { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(titel)}</dc:title><dc:subject>Vietnam · Mai 2027</dc:subject><dc:language>de-DE</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${jetzt}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${jetzt}</dcterms:modified></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Reiseplanung</Application></Properties>` },
    { name: 'word/document.xml', data: doc },
    { name: 'word/_rels/document.xml.rels', data: rels },
    { name: 'word/styles.xml', data: stylesXml() },
    { name: 'word/numbering.xml', data: numberingXml() },
    { name: 'word/settings.xml', data: settingsXml() },
    { name: 'word/footer1.xml', data: footerXml('Vietnam · Mai 2027') },
    { name: 'word/fontTable.xml', data: fontTableXml() },
  ];
  return zip(files);
}

// ---------- Öffentliche Funktionen ----------
export function wordGesamt(R, ctx = {}) {
  const D = neuesDok(S(R.titel) || 'Unsere Vietnamreise');
  kopfBlock(D, R, ctx, D.titel, routeText(R));
  D.add(para(run('Dieses Dokument gehört euch: Texte ändern, Zeilen ergänzen, Kästchen anklicken. Die Überschriften erscheinen in Word im Navigationsbereich, so springt ihr schnell zu jedem Tag.', { i: true, color: GREY })));
  abschnittUeberblick(D, R, ctx);
  abschnittFluege(D, R, ctx);
  D.add(h1('Unterkünfte'));
  D.add(tabUnterkuenfte(D, R, ctx));
  D.add(h1('Wege und Transfers'));
  D.add(tabTransfers(D, R, ctx));
  if (A(R.buchen).length) {
    D.add(h1('Buchungsliste'));
    D.add(para(run('Was sich lohnt, vorher festzumachen. Ein Klick auf das Kästchen hakt es ab.', { color: GREY })));
    D.add(tabBuchungen(D, R));
  }
  D.add(h1('Tag für Tag', { pageBreak: true }));
  R.tage.forEach((t, i) => tagAbschnitt(D, R, ctx, t, { linie: i > 0 }));
  return paket(D);
}

export function wordUnterkuenfte(R, ctx = {}) {
  const D = neuesDok('Unterkünfte');
  kopfBlock(D, R, ctx, 'Unterkünfte', S(R.titel));
  D.add(tabUnterkuenfte(D, R, ctx));
  D.add(h1('Zum Ausfüllen'));
  D.add(para(run('Tragt hier ein, was ihr gebucht habt. So habt ihr unterwegs alles auf einen Blick.', { color: GREY })));
  R.stationen.forEach((s) => {
    const zeit = s.checkin ? `${datumText(s.checkin)} bis ${datumText(s.checkout)}` : `Tag ${s.ankunftTag} bis ${s.abreiseTag}`;
    D.add(h2(`${s.o?.name || s.ort} · ${naechteText(s.naechte)}`));
    D.add(para(run(zeit, { color: GREY }), { keepNext: true }));
    D.add(tabelle(D, {
      cols: [28, 72], zebra: false, kopfSpalte: true,
      rows: [['Unterkunft', ''], ['Adresse', ''], ['Telefon / E-Mail', ''], ['Buchungsnummer', ''], ['Check-in ab / Check-out bis', ''], ['Notizen', '']].map(([a, b]) => [{ runs: run(a, { b: true }) }, b]),
    }));
  });
  return paket(D);
}

export function wordTransfers(R, ctx = {}) {
  const D = neuesDok('Flüge und Transfers');
  kopfBlock(D, R, ctx, 'Flüge und Transfers', routeText(R));
  abschnittFluege(D, R, ctx);
  D.add(h1('Wege und Transfers'));
  D.add(tabTransfers(D, R, ctx));
  D.add(h1('Die Strecken im Einzelnen'));
  for (const t of R.transfers) {
    D.add(h2(`Tag ${t.tag}${datumText(t.datum) ? ` · ${datumText(t.datum)}` : ''} · ${trStrecke(R, ctx, t)}`));
    D.add(para(run(`${trMittel(t)} · ${stdText(t.dauer_min)}`, { b: true, color: JADE2 })));
    if (S(t.text)) D.add(paras(D, t.text));
    if (A(t.schritte).length) {
      D.add(para(run('Etappen:', { b: true }), { keepNext: true }));
      for (const s of t.schritte) D.add(bullet(run(`${modeLabel(s.art)}: ${ortName(R, ctx, s.von)} → ${ortName(R, ctx, s.nach)}`) + run(`, ${stdText(s.dauer_min)}`, { color: GREY }) + (istUrl(s.url) ? run(' · ') + hlink(D, s.url, domain(s.url)) : '')));
    }
    if (S(t.buchen)) D.add(para(run('Buchen: ', { b: true }) + inl(D, t.buchen)));
    if (istUrl(t.url)) D.add(para(run('Link: ', { b: true }) + hlink(D, t.url, domain(t.url))));
    if (S(t.bitte_pruefen)) D.add(para(run('Bitte prüfen: ', { b: true }) + inl(D, t.bitte_pruefen), { style: 'Tipp' }));
    const andere = A(t.optionen).filter((o) => o.id !== t.id);
    if (andere.length) D.add(para(run('Andere Möglichkeiten: ', { b: true }) + run(andere.map((o) => `${trMittel(o)} (${stdText(o.dauer_min)})`).join('; ')), { style: 'Hinweis' }));
  }
  return paket(D);
}

export function wordBuchungen(R, ctx = {}) {
  const D = neuesDok('Buchungsplanung');
  kopfBlock(D, R, ctx, 'Buchungsplanung', S(R.titel));
  D.add(para(run('Das meiste bucht ihr entspannt vor Ort. Diese Dinge lohnt es, vorher festzumachen. Ein Klick auf das Kästchen hakt sie ab.', { color: GREY })));
  if (A(R.buchen).length) D.add(tabBuchungen(D, R));
  else D.add(para(run('Noch nichts zu buchen.', { i: true, color: GREY })));
  D.add(h2('Eigene Punkte'));
  D.add(tabelle(D, { cols: [5, 35, 22, 38], head: ['', 'Was', 'Wann', 'Wo / Wie'], rows: [0, 1, 2].map(() => [{ runs: kaestchen(D) }, '', '', '']) }));
  return paket(D);
}

export function wordTage(R, ctx = {}) {
  const D = neuesDok('Tagesplan');
  kopfBlock(D, R, ctx, 'Tagesplan', routeText(R));
  const rows = R.tage.map((t) => {
    const prog = [para(run(S(t.titel), { b: true }), { style: 'Tabellentext' })];
    for (const it of t.items) prog.push(para((S(it.zeit) ? run(`${S(it.zeit)}  `, { b: true, color: JADE2 }) : '') + (it.highlight ? run('★ ', { b: true, color: 'B8862F' }) : '') + run(S(it.titel)), { style: 'Tabellentext', ind: 'w:left="113"' }));
    if (!t.items.length && t.typ === 'voll') prog.push(para(run('Freier Tag', { i: true, color: GREY }), { style: 'Tabellentext' }));
    if (S(t.notiz)) prog.push(para(run('Notiz: ', { b: true }) + inl(D, t.notiz), { style: 'Tabellentext' }));
    const tr = t.transfer;
    const unterwegs = tr ? { xml: [zText(D, trMittel(tr)), zText(D, trStrecke(R, ctx, tr)), para(run(stdText(tr.dauer_min), { color: GREY }), { style: 'Tabellentext' })].join('') } : '';
    const d = toDate(t.datum);
    return [{ runs: run(String(t.nr), { b: true }) }, d ? `${WD[d.getUTCDay()]}, ${kurzDatum(d)}` : '', t.typ === 'abflug' ? 'Abflug' : S(t.oname), { xml: prog.join('') }, unterwegs];
  });
  D.add(tabelle(D, { cols: [6, 13, 14, 47, 20], head: ['Tag', 'Datum', 'Ort', 'Programm', 'Unterwegs'], rows }));
  return paket(D);
}
