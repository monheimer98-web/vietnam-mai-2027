// Reiseplan als Excel-Arbeitsmappe: ein Startdatum, alle Daten per Formel.
// Gemeinsam genutzt vom Build (vorgefertigte Datei) und von „Mein Plan“ im Browser.
import { writeXlsx, dateSerial } from './xlsx.js?v=11535c2b';
import { MODES, CATS, gmapsSearch, planTage } from './shared.js?v=11535c2b';

const START = '$C$4'; // Zelle mit dem Startdatum auf Blatt „Reiseplan“
const ref = `Reiseplan!${START}`;

// plan (optional) = Daten aus „Mein Plan“: {start, tage:[{nr, items:[{zeit,titel,text,done,ort}], notiz}], buchen:[{was,wann,wo,url,done}]}
export function planWorkbook(v, plan) {
  const start = plan?.start ? new Date(plan.start + 'T00:00:00Z') : v.start;
  const s0 = dateSerial(start);
  const rows = planTage(v);
  const pByNr = new Map((plan?.tage || []).map((t) => [t.nr, t]));
  const itemsOf = (r) => {
    const p = pByNr.get(r.nr);
    if (p) return p.items || [];
    return (r.tag?.programm || []).map((x) => ({ zeit: x.zeit, titel: x.titel, text: x.text, ort: x.ort, done: false }));
  };
  const titel = `Vietnam · Mai 2027 — Variante ${v.buchstabe}: ${v.titel}`;

  // Blatt 1: Reiseplan
  const R = [];
  R.push({ h: 34, cells: [{ v: titel, s: 'title' }] });
  R.push({ h: 30, cells: [{ v: 'Tragt in das gelbe Feld euer Abflugdatum (Tag 0) ein. Alle Daten und Wochentage in dieser Datei passen sich automatisch an.', s: 'subtitle' }] });
  R.push(null);
  R.push({ h: 26, cells: [{ v: 'Startdatum (Abflug, Tag 0):', s: 'label' }, null, { v: s0, s: 'input' }, { v: 'Rückkehr:', s: 'label' }, { f: `${START}+${rows.length - 1}`, v: s0 + rows.length - 1, s: 'date' }] });
  R.push(null);
  R.push({ h: 22, cells: ['Tag', 'Datum', 'Wochentag', 'Ort', 'Tagesthema', 'Programm', 'Unterwegs', 'Essen', 'Eigene Notizen'].map((v) => ({ v, s: 'header' })) });
  const head = R.length;
  for (const r of rows) {
    const rn = R.length + 1;
    const items = itemsOf(r).filter((i) => !i.removed);
    const prog = items.map((i) => `${i.done ? '[x] ' : ''}${i.zeit ? i.zeit + '  ' : ''}${i.titel}`).join('\n');
    const unterwegs = (r.tag?.unterwegs || []).map((u) => `${MODES[u.art]?.label || ''}${u.von || u.nach ? `: ${u.von}${u.nach ? ' → ' + u.nach : ''}` : ''}${u.dauer ? ` (${u.dauer})` : ''}`).join('\n');
    const essen = (r.tag?.essen || []).map((e) => e.name).join('\n');
    const notiz = pByNr.get(r.nr)?.notiz || '';
    const band = r.nr === 0 || r.nr === rows.length - 1;
    const lines = Math.max(1, prog.split('\n').length, unterwegs.split('\n').length, essen.split('\n').length, Math.ceil(notiz.length / 40));
    R.push({ h: Math.min(160, 6 + 15 * lines), cells: [
      { v: r.nr, s: band ? 'band' : 'center' },
      { f: `${START}+A${rn}`, v: s0 + r.nr, s: band ? 'bandDate' : 'date' },
      { f: `B${rn}`, v: s0 + r.nr, s: band ? 'bandWeekday' : 'weekday' },
      { v: r.ortName, s: band ? 'band' : 'bold' },
      { v: r.titel || (r.ortName ? `Freier Tag in ${r.ortName}` : ''), s: band ? 'band' : 'text' },
      { v: prog, s: band ? 'band' : 'text' },
      { v: unterwegs, s: band ? 'band' : 'text' },
      { v: essen, s: band ? 'band' : 'text' },
      { v: notiz, s: band ? 'band' : 'text' },
    ] });
  }
  const sheets = [{ name: 'Reiseplan', cols: [6, 16, 12, 18, 30, 46, 34, 26, 36], rows: R, merges: ['A1:I1', 'A2:I2', 'A4:B4'], freeze: head, autofilter: `A${head}:I${R.length}` }];

  // Blatt 2: Programm im Detail
  const Pr = [{ h: 30, cells: [{ v: 'Programm Tag für Tag', s: 'title' }] }, { cells: [{ v: 'Die Daten kommen aus dem Startdatum im Blatt „Reiseplan“. Spalte „Erledigt“ zum Abhaken (x).', s: 'subtitle' }] }, null,
    { h: 22, cells: ['Tag', 'Datum', 'Zeit', 'Programmpunkt', 'Beschreibung', 'Ort', 'Karte', 'Erledigt'].map((v) => ({ v, s: 'header' })) }];
  const pHead = Pr.length;
  for (const r of rows) for (const i of itemsOf(r).filter((i) => !i.removed)) {
    const rn = Pr.length + 1;
    const g = i.ort ? gmapsSearch(i.ort) : '';
    Pr.push({ cells: [{ v: r.nr, s: 'center' }, { f: `${ref}+A${rn}`, v: s0 + r.nr, s: 'date' }, i.zeit || '', { v: i.titel || '', s: 'bold' }, i.text || '', i.ort?.name || '', g ? { link: { url: g, label: 'In Google Maps' } } : '', { v: i.done ? 'x' : '', s: 'center' }] });
  }
  sheets.push({ name: 'Programm', cols: [6, 16, 12, 32, 60, 26, 16, 10], rows: Pr, merges: ['A1:H1', 'A2:H2'], freeze: pHead, autofilter: `A${pHead}:H${Math.max(pHead, Pr.length)}` });

  // Blatt 3: Unterwegs (Züge, Boote, Flüge) mit Buchungslinks
  const U = [{ h: 30, cells: [{ v: 'Unterwegs: Züge, Boote, Flüge, Fahrer', s: 'title' }] }, null,
    { h: 22, cells: ['Tag', 'Datum', 'Verkehrsmittel', 'Von', 'Nach', 'Dauer', 'So geht es', 'Buchen', 'Link 1', 'Link 2'].map((v) => ({ v, s: 'header' })) }];
  const uHead = U.length;
  for (const r of rows) for (const u of r.tag?.unterwegs || []) {
    const rn = U.length + 1;
    U.push({ cells: [{ v: r.nr, s: 'center' }, { f: `${ref}+A${rn}`, v: s0 + r.nr, s: 'date' }, { v: MODES[u.art]?.label || '', s: 'bold' }, u.von, u.nach, u.dauer, (u.selbst ? '' : 'Nicht selbst buchbar: ') + u.wie, u.buchen, ...u.links.slice(0, 2).map((l) => ({ link: l }))] });
  }
  sheets.push({ name: 'Unterwegs', cols: [6, 16, 14, 20, 20, 12, 50, 26, 24, 24], rows: U, merges: ['A1:J1'], freeze: uHead });

  // Blatt 4: Vorab buchen
  const buchen = plan?.buchen || v.vorab_buchen.map((b) => ({ ...b, done: false }));
  const B = [{ h: 30, cells: [{ v: 'Vorab buchen', s: 'title' }] }, { cells: [{ v: 'Alles, was ihr vor der Reise reservieren solltet. Spalte „Erledigt“ zum Abhaken (x).', s: 'subtitle' }] }, null,
    { h: 22, cells: ['Erledigt', 'Was', 'Wann', 'Wo', 'Link'].map((v) => ({ v, s: 'header' })) }];
  for (const b of buchen.filter((b) => !b.removed)) B.push({ cells: [{ v: b.done ? 'x' : '', s: 'center' }, { v: b.was, s: 'bold' }, b.wann, b.wo, b.url ? { link: { url: b.url, label: b.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') } } : ''] });
  if (v.nicht_selbst.length) {
    B.push(null, { h: 24, cells: [{ v: 'Geht nicht allein', s: 'section' }] }, { h: 22, cells: ['', 'Was', 'Warum', 'So bucht ihr es'].map((v) => ({ v, s: 'header' })) });
    for (const n of v.nicht_selbst) B.push({ cells: ['', { v: n.was, s: 'bold' }, n.warum, n.wie] });
  }
  sheets.push({ name: 'Vorab buchen', cols: [10, 36, 24, 40, 40], rows: B, merges: ['A1:E1', 'A2:E2'], freeze: 4 });

  // Blatt 5: Orte
  const O = [{ h: 30, cells: [{ v: 'Orte und Nächte', s: 'title' }] }, null, { h: 22, cells: ['Ort', 'Nächte', 'Ankunft', 'Abreise', 'Schön wohnen', 'Karte'].map((v) => ({ v, s: 'header' })) }];
  const firstDay = {}; const lastDay = {};
  for (const r of rows) if (r.ort) { if (firstDay[r.ort] == null) firstDay[r.ort] = r.nr; lastDay[r.ort] = r.nr; }
  for (const o of v.orte) {
    const a = firstDay[o.id], n = o.naechte ?? (lastDay[o.id] != null ? lastDay[o.id] - a + 1 : null);
    O.push({ cells: [{ v: o.name, s: 'bold' }, n != null ? n : '', a != null ? { f: `${ref}+${a}`, v: s0 + a, s: 'date' } : '', a != null && n != null ? { f: `${ref}+${a + n}`, v: s0 + a + n, s: 'date' } : '', o.wohnen, { link: { url: gmapsSearch({ gmaps: o.name + ' Vietnam' }), label: 'In Google Maps' } }] });
  }
  sheets.push({ name: 'Orte', cols: [26, 9, 16, 16, 60, 16], rows: O, merges: ['A1:F1'], freeze: 3 });

  // Blatt 6: Hotspots
  const H = [{ h: 30, cells: [{ v: 'Hotspots', s: 'title' }] }, null, { h: 22, cells: ['Name', 'Ort', 'Tag', 'Art', 'Beschreibung', 'Karte'].map((v) => ({ v, s: 'header' })) }];
  for (const h of v.hotspots) H.push({ cells: [{ v: h.name, s: 'bold' }, v.ortById[h.ort]?.name || '', h.tag != null ? { v: h.tag, s: 'center' } : '', CATS[h.kategorie]?.label || '', h.text, { link: { url: gmapsSearch(h), label: 'In Google Maps' } }] });
  sheets.push({ name: 'Hotspots', cols: [30, 22, 7, 16, 60, 16], rows: H, merges: ['A1:F1'], freeze: 3, autofilter: `A3:F${Math.max(3, H.length)}` });

  return writeXlsx({ sheets, title: titel });
}
