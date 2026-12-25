// Reise-Baukasten: Katalog, Wege, Tagesplan, Prüfung und Bewertung.
// Reine Logik ohne DOM, läuft im Browser und in Node (Tests, PDF-Bau).
import { S, A, normCat, normMode, addDays, isoDate, WD } from './shared.js?v=f97c3f30';

const num = (x) => { const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : x; return Number.isFinite(n) ? n : null; };
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
let _u = 0;
export const uid = () => `u${Date.now().toString(36)}${(_u++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ---------- Zeiten ----------
export function dauerText(min, kurz = false) {
  if (min == null || !Number.isFinite(min)) return '';
  const m = Math.max(0, Math.round(min / 15) * 15);
  if (m < 60) return `ca. ${Math.max(10, Math.round(min / 5) * 5)} Min.`;
  const h = Math.floor(m / 60), r = m % 60;
  const hs = r === 0 ? `${h}` : r === 30 ? `${h},5` : r === 15 ? `${h} ¼`.replace(' ', '') : `${h} ¾`.replace(' ', '');
  return `ca. ${hs} ${kurz ? 'Std.' : (h === 1 && r === 0 ? 'Stunde' : 'Std.')}`;
}
export const stdText = (min) => dauerText(min, true);
const hhmm = (s) => { const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
export const zeitText = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const dParse = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
const dayDiff = (a, b) => Math.round((b - a) / 86400000);

// ---------- Geografie ----------
export function km(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return 0;
  const R = 6371, r = Math.PI / 180;
  const dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---------- Katalog ----------
// raw: Liste von Teil-Katalogen (Nord, Süd …) im Schema aus KONZEPT.md
export function katalog(raws) {
  const K = { orte: {}, ortListe: [], akt: {}, aktVon: {}, flug: {}, verb: {}, verbById: {}, vorschlaege: {}, quellen: [] };
  for (const raw of A(raws)) {
    for (const o of A(raw.orte)) {
      const id = S(o.id); if (!id || K.orte[id]) continue;
      K.orte[id] = {
        id, name: S(o.name), region: S(o.region) || 'Mitte', lat: num(o.lat), lng: num(o.lng),
        kurz: S(o.kurz), text: S(o.text), wohnen: S(o.wohnen), foto: S(o.foto),
        min: Math.max(1, num(o.naechte_min) || 1), ideal: Math.max(1, num(o.naechte_ideal) || num(o.naechte_min) || 2), max: num(o.naechte_max) || 6,
        flughafen: S(o.flughafen), flughafen_min: num(o.flughafen_min) ?? 60, kategorien: A(o.kategorien).map(normCat),
      };
    }
    for (const f of A(raw.flughaefen)) { const id = S(f.id); if (id && !K.flug[id]) K.flug[id] = { id, name: S(f.name), ort: S(f.ort), lat: num(f.lat), lng: num(f.lng), international: !!f.international }; }
    for (const a of A(raw.aktivitaeten)) {
      const id = S(a.id); if (!id || K.akt[id]) continue;
      const ab = A(a.ab).map((x) => (typeof x === 'string' ? { ort: x, anfahrt_min: 0, wie: '' } : { ort: S(x.ort), anfahrt_min: num(x.anfahrt_min) || 0, wie: S(x.wie) })).filter((x) => x.ort);
      K.akt[id] = {
        id, titel: S(a.titel), kategorie: normCat(a.kategorie), ab, vor_ort_min: num(a.vor_ort_min) || 120,
        tageszeit: S(a.tageszeit) || 'flexibel', highlight: !!a.highlight, kurz: S(a.kurz), text: S(a.text), tipp: S(a.tipp),
        selbst: a.selbst !== false, wie_organisieren: S(a.wie_organisieren), geschlossen: A(a.geschlossen).map(S),
        bitte_pruefen: S(a.bitte_pruefen), gmaps: S(a.gmaps), lat: num(a.lat), lng: num(a.lng), foto: S(a.foto), varianten: A(a.varianten).map(S),
      };
    }
    for (const v of A(raw.verbindungen)) {
      const von = S(v.von), nach = S(v.nach); if (!von || !nach || von === nach) continue;
      const id = S(v.id) || `${von}-${nach}-${normMode(v.art)}`;
      if (K.verbById[id]) continue;
      const o = { id, von, nach, nur_richtung: !!v.nur_richtung, art: normMode(v.art), titel: S(v.titel), dauer_min: num(v.dauer_min) || 240, schoen: !!v.schoen, text: S(v.text), buchen: S(v.buchen), url: S(v.url), selbst: v.selbst !== false, bitte_pruefen: S(v.bitte_pruefen) };
      K.verbById[id] = o;
      (K.verb[pk(von, nach)] ||= []).push(o);
    }
    for (const t of A(raw.tagesvorschlaege)) { const ort = S(t.ort); if (!ort) continue; (K.vorschlaege[ort] ||= []).push({ ort, nr: num(t.nr) || 99, titel: S(t.titel), akt: A(t.aktivitaeten).map(S) }); }
    K.quellen.push(...A(raw.quellen));
  }
  for (const id in K.vorschlaege) K.vorschlaege[id].sort((a, b) => a.nr - b.nr).forEach((t) => { t.akt = t.akt.filter((x) => K.akt[x]); });
  for (const a of Object.values(K.akt)) for (const x of a.ab) if (K.orte[x.ort]) (K.aktVon[x.ort] ||= []).push(a);
  for (const id in K.aktVon) K.aktVon[id].sort((a, b) => (b.highlight - a.highlight) || anf(a, id) - anf(b, id));
  const RO = { Norden: 0, Mitte: 1, 'Süden': 2 };
  K.ortListe = Object.values(K.orte).filter((o) => o.lat != null).sort((a, b) => (RO[a.region] ?? 1) - (RO[b.region] ?? 1) || b.lat - a.lat);
  K.wege = {}; // Zwischenspeicher
  return K;
}
const pk = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const anf = (a, ort) => (a.ab.find((x) => x.ort === ort)?.anfahrt_min ?? 999);
export const aktAb = (a, ort) => a.ab.find((x) => x.ort === ort) || null;
export function aktDauer(a, ort) { const x = aktAb(a, ort); return a.vor_ort_min + 2 * (x ? x.anfahrt_min : 0); }

// ---------- Wege zwischen Orten ----------
const UMSTIEG = 45;
function schaetzung(K, a, b) {
  const d = km(K.orte[a], K.orte[b]);
  const auto = Math.round((d * 1.35) / 48 * 60 + 20);
  return { id: `schaetzung:${a}-${b}`, von: a, nach: b, art: 'auto', titel: 'Auto mit Fahrer', dauer_min: auto, schoen: false, text: 'Für diese Strecke gibt es keine direkte Empfehlung; die Zeit ist aus der Entfernung geschätzt.', buchen: 'Fahrer über die Unterkunft anfragen.', url: '', selbst: true, bitte_pruefen: 'Fahrzeit vor Ort erfragen.', geschaetzt: true };
}
// Gegenrichtung: Titel neutral, Beschreibung bleibt als Hinweis (sie ist für die andere Richtung geschrieben)
const ML = { zug: 'Zug', flug: 'Flug', boot: 'Boot', auto: 'Auto mit Fahrer', bus: 'Bus', grab: 'Grab-Auto', fuss: 'Zu Fuß' };
function richtung(o, von) {
  if (o.von === von) return o;
  const neutral = !/(\bab\b|\bnach\b|–|→|-|\bweiter|\bbis\b|\bvon\b|\bzum\b|\bzur\b)/i.test(o.titel);
  return { ...o, von: o.nach, nach: o.von, umgekehrt: true, titel_orig: o.titel, titel: neutral && o.titel ? o.titel : `${ML[o.art] || 'Fahrt'}${o.schoen ? ', schöne Strecke' : ''}` };
}
// Kürzester Weg (Dijkstra) über die bekannten Verbindungen
function kuerzester(K, a, b) {
  const key = `${a}>${b}`;
  if (K.wege[key] !== undefined) return K.wege[key];
  const dist = { [a]: 0 }, prev = {}, done = new Set();
  const adj = {};
  for (const opts of Object.values(K.verb)) {
    const both = opts.filter((o) => !o.nur_richtung);
    if (both.length) { const best = both.reduce((m, o) => (o.dauer_min < m.dauer_min ? o : m)); (adj[best.von] ||= []).push([best.nach, best]); (adj[best.nach] ||= []).push([best.von, best]); }
    for (const o of opts.filter((x) => x.nur_richtung)) (adj[o.von] ||= []).push([o.nach, o]);
  }
  while (true) {
    let u = null; for (const n in dist) if (!done.has(n) && (u == null || dist[n] < dist[u])) u = n;
    if (u == null || u === b) break;
    done.add(u);
    for (const [v, o] of adj[u] || []) { const nd = dist[u] + o.dauer_min + UMSTIEG; if (dist[v] == null || nd < dist[v]) { dist[v] = nd; prev[v] = [u, o]; } }
  }
  let res = null;
  if (dist[b] != null) {
    const steps = []; let c = b;
    while (c !== a) { const [p, o] = prev[c]; steps.unshift(richtung(o, p)); c = p; }
    res = steps;
  }
  K.wege[key] = res;
  return res;
}
// Alle Optionen für eine Strecke; [0] ist die Empfehlung
export function optionen(K, a, b) {
  const ck = `${a}>${b}`; K.opt ||= {};
  if (K.opt[ck]) return K.opt[ck];
  return (K.opt[ck] = optionen_(K, a, b));
}
function optionen_(K, a, b) {
  const direct = (K.verb[pk(a, b)] || []).filter((o) => !o.nur_richtung || o.von === a).map((o) => richtung(o, a));
  const opts = [...direct];
  const path = kuerzester(K, a, b);
  if (path && path.length > 1) {
    const d = path.reduce((s, o) => s + o.dauer_min, 0) + UMSTIEG * (path.length - 1);
    if (!direct.length || d < Math.min(...direct.map((o) => o.dauer_min)) - 60) {
      const via = path.slice(0, -1).map((o) => K.orte[o.nach]?.name || o.nach);
      const main = path.reduce((m, o) => (o.dauer_min > m.dauer_min ? o : m));
      opts.push({ id: `via:${path.map((o) => o.id).join('+')}`, von: a, nach: b, art: main.art, titel: `Über ${via.join(' und ')}`, dauer_min: d, schoen: path.some((o) => o.schoen), schritte: path, text: '', buchen: '', url: main.url, selbst: path.every((o) => o.selbst), bitte_pruefen: path.map((o) => o.bitte_pruefen).filter(Boolean).join(' ') });
    }
  }
  if (!opts.length) opts.push(schaetzung(K, a, b));
  const fast = Math.min(...opts.map((o) => o.dauer_min));
  const score = (o) => o.dauer_min - (o.schoen && o.art !== 'flug' ? 120 : 0) + (o.geschaetzt ? 60 : 0);
  return opts.sort((x, y) => score(x) - score(y) || x.dauer_min - y.dauer_min).map((o) => ({ ...o, schneller: o.dauer_min === fast }));
}
export function weg(K, a, b, wahl) {
  if (a === b) return { id: 'gleich', von: a, nach: b, art: 'fuss', titel: 'Am selben Ort', dauer_min: 0, optionen: [] };
  const opts = optionen(K, a, b);
  const o = (wahl && opts.find((x) => x.id === wahl)) || opts[0];
  return { ...o, optionen: opts };
}

// Flughafen <-> Ort (Minuten), inklusive Weg zum Flughafen-Ort
export function flughafenWeg(K, apId, ortId) {
  const ap = K.flug[apId], o = K.orte[ortId];
  if (!ap || !o) return null;
  if (o.flughafen === apId) return { dauer_min: o.flughafen_min, schritte: [], text: `${o.name} liegt ${stdText(o.flughafen_min)} vom Flughafen ${ap.name}.` };
  const apOrt = K.orte[ap.ort];
  if (!apOrt) return { dauer_min: Math.round(km(ap, o) * 1.35 / 48 * 60 + 30), schritte: [], text: '', geschaetzt: true };
  const w = weg(K, ap.ort, ortId);
  return { dauer_min: apOrt.flughafen_min + w.dauer_min, weg: w, text: `Vom Flughafen ${ap.name} sind es bis ${o.name} ${stdText(apOrt.flughafen_min + w.dauer_min)}${w.art === 'flug' ? ' mit Inlandsflug' : ''}.` };
}
export function besterFlughafen(K, ortId) {
  const intl = Object.values(K.flug).filter((f) => f.international);
  let best = null;
  for (const f of intl) { const w = flughafenWeg(K, f.id, ortId); if (w && (!best || w.dauer_min < best.w.dauer_min)) best = { f, w }; }
  return best;
}

// ---------- Neue Reise ----------
export function neueReise({ name, vorlage, naechte = 13, start = null, flug = null } = {}) {
  return { format: 'vn27-reise', version: 1, id: uid(), name: S(name) || 'Unsere Vietnamreise', erstellt: new Date().toISOString(), geaendert: new Date().toISOString(), vorlage: vorlage || null, start, naechte, flug: flug || { gebucht: false, an: { flughafen: '', datum: '', zeit: '' }, ab: { flughafen: '', datum: '', zeit: '' } }, stationen: [], tage: {}, notizen: '' };
}
// Dauer eines Programmpunkts aus der Zeitangabe („10:30–13:30“) schätzen
export function dauerAusZeit(zeit, titel = '') {
  const m = String(zeit || '').match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/);
  if (m) { const d = (+m[3] * 60 + +m[4]) - (+m[1] * 60 + +m[2]); if (d > 0 && d < 900) return d; }
  if (/frühstück|kaffee|café|abendessen|mittag|essen|garküche|bánh|phở|bún/i.test(titel)) return 60;
  return 90;
}
export function vItem(pp) { return { uid: uid(), zeit: S(pp.zeit), v: { titel: S(pp.titel), text: S(pp.text), tipp: S(pp.tipp), ort: pp.ort || null }, dauer_min: dauerAusZeit(pp.zeit, pp.titel) }; }
// Tagesvorschlag einer Variante als Items
export function vorschlagItems(v, nr) { const t = v?.tage.find((x) => x.nr === nr); return t ? t.programm.map(vItem) : []; }

// Plan aus einer (normalisierten) Variante: Stationen, Nächte, Tage mit den ausgearbeiteten Programmen
export function ausVariante(K, v, p) {
  const ids = v.orte.filter((o) => o.naechte > 0 && !o.abstecher).map((o) => ({ ort: o.id, naechte: o.naechte }));
  p.stationen = ids.map((s) => ({ uid: uid(), ort: s.ort, naechte: s.naechte, weiter: null }));
  p.basis = { v: v.id, titel: v.titel, untertitel: v.untertitel };
  p.tage = {};
  let nr = 1;
  for (const s of p.stationen) for (let j = 0; j < s.naechte; j++, nr++) p.tage[`${s.uid}:${j}`] = { quelle: { v: v.id, tag: nr }, items: vorschlagItems(v, nr), notiz: '' };
  p.tage.abreise = { quelle: { v: v.id, tag: nr }, items: vorschlagItems(v, nr), notiz: '' };
  // Verkehrsmittel wie in der Variante
  for (let i = 0; i < p.stationen.length - 1; i++) {
    const a = p.stationen[i].ort, b = p.stationen[i + 1].ort;
    const seg = v.route.find((r) => r.von.id === a && r.nach.id === b) || v.route.filter((r) => r.nach.id === b).pop();
    const o = seg && optionen(K, a, b).find((x) => x.art === seg.art);
    if (o) p.stationen[i].weiter = o.id;
  }
  p.naechte = p.stationen.reduce((s, x) => s + x.naechte, 0);
  const apOf = (s) => (/Đà Nẵng|Da Nang/i.test(s) ? 'DAD' : /Hanoi/i.test(s) ? 'HAN' : /Saigon|Hồ-Chí-Minh|Ho Chi Minh/i.test(s) ? 'SGN' : /Huế/i.test(s) ? 'HUI' : '');
  if (v.anreise) {
    const hin = String(v.anreise.hin || ''), zur = String(v.anreise.zurueck || '');
    p.flugWunsch = { an: apOf(hin.split('→').pop() || hin), ab: apOf(zur.split('→')[0] || zur), art: S(v.anreise.art), text: S(v.anreise.warum) };
  }
  if (v.beispieltermin?.abflug) { const m = String(v.beispieltermin.abflug).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m && !p.start) p.start = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return p;
}
// Alte Vorlage-Logik (Katalog), für eine ganz eigene Reise
export function ausKatalogVorlage(K, v, p) {
  const ids = v.orte.filter((o) => o.naechte > 0 && K.orte[o.id]).map((o) => ({ ort: o.id, naechte: o.naechte }));
  p.stationen = ids.map((s) => ({ uid: uid(), ort: s.ort, naechte: s.naechte, weiter: null }));
  // Verkehrsmittel wie in der Variante, wenn es die Option gibt
  for (let i = 0; i < p.stationen.length - 1; i++) {
    const a = p.stationen[i].ort, b = p.stationen[i + 1].ort;
    const seg = v.route.find((r) => r.von.id === a && r.nach.id === b) || v.route.filter((r) => r.nach.id === b).pop();
    const opts = optionen(K, a, b);
    const o = seg && opts.find((x) => x.art === seg.art);
    if (o) p.stationen[i].weiter = o.id;
  }
  p.naechte = p.stationen.reduce((s, x) => s + x.naechte, 0);
  if (v.anreise) {
    const an = /Đà Nẵng|Da Nang/i.test(v.anreise.hin || '') ? 'DAD' : /Hanoi/i.test(v.anreise.hin || '') ? 'HAN' : /Saigon|Hồ-Chí-Minh/i.test(v.anreise.hin || '') ? 'SGN' : '';
    const ab = /^Hanoi/i.test(v.anreise.zurueck || '') ? 'HAN' : /^Đà Nẵng|^Da Nang/i.test(v.anreise.zurueck || '') ? 'DAD' : /^Saigon|^Hồ/i.test(v.anreise.zurueck || '') ? 'SGN' : '';
    p.flugWunsch = { an, ab };
  }
  fuelleAlle(K, p, false);
  return p;
}

// ---------- Berechnung ----------
const TAG_MIN = 720;   // 08:00 bis 20:00
const ANGENEHM = 480;  // darüber wird es voll
export function sollNaechte(p) {
  const f = p.flug;
  if (f?.gebucht && f.an?.datum && f.ab?.datum) {
    const a = dParse(f.an.datum), b = dParse(f.ab.datum);
    if (a && b) { let n = dayDiff(a, b); const z = hhmm(f.ab.zeit); if (z != null && z < 300) n -= 1; return Math.max(0, n); }
  }
  return p.naechte || 0;
}
export function startDatum(p) {
  const f = p.flug;
  if (f?.gebucht && f.an?.datum) { const a = dParse(f.an.datum); if (a) return addDays(a, -1); }
  return dParse(p.start);
}
export function tagesKeys(p) {
  const keys = [];
  for (const s of p.stationen) for (let i = 0; i < s.naechte; i++) keys.push(`${s.uid}:${i}`);
  keys.push('abreise');
  return keys;
}

// V: normalisierte Varianten (id -> v), für Tagestexte, Fotos und Ortsdaten der Basis
export function ortDaten(K, V, id, basisId) {
  const k = K.orte[id];
  const bv = V?.[basisId];
  const vo = bv?.ortById?.[id] || Object.values(V || {}).map((v) => v.ortById?.[id]).find(Boolean);
  if (!k && !vo) return { id, name: id, lat: null, lng: null, min: 1, ideal: 2, max: 6, text: '', wohnen: '', foto: '', kurz: '' };
  return { ...(k || { id, region: '', min: 1, ideal: vo.naechte || 2, max: 6, flughafen: '', flughafen_min: 60, kategorien: [], kurz: '' }), name: k?.name || vo.name, lat: k?.lat ?? vo.lat, lng: k?.lng ?? vo.lng, text: vo?.einleitung || k?.text || '', wohnen: vo?.wohnen || k?.wohnen || '', foto: vo?.foto || k?.foto || '' };
}

// Höhepunkte: vorgeschlagene Tagespunkte bekommen einen Stern, wenn sie einem Höhepunkt
// der Route oder einem Höhepunkt im Ortskatalog entsprechen
const HL_STOP = new Set(['und', 'oder', 'mit', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'zum', 'zur', 'vom', 'von', 'nach', 'über', 'durch', 'auf', 'aus', 'bei', 'ins', 'ihr', 'euch', 'am', 'im', 'an', 'in']);
const hlNorm = (x) => S(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const hlTok = (x) => hlNorm(x).split(/[^a-z0-9äöüß]+/).filter((w) => w.length >= 4 && !HL_STOP.has(w));
const HL_ALLG = new Set(['abend', 'abends', 'morgen', 'morgens', 'morgenlicht', 'mittag', 'sonnenuntergang', 'sonnenaufgang', 'altstadt', 'fluss', 'markt', 'strand', 'boot', 'zurück', 'weiter', 'letzte', 'erster', 'ersten', 'stunde', 'goldene', 'fahrer', 'fahrrad', 'zimmer', 'essen', 'abendessen', 'frühstück', 'hotel', 'bummel', 'spaziergang', 'tempel', 'pagode', 'kaiserstadt', 'stadt', 'dorf', 'insel', 'bucht', 'hafen', 'bahnhof', 'licht', 'lichter', 'phong', 'hanoi', 'saigon', 'bình', 'binh', 'ankommen', 'ausruhen', 'delta', 'aussichtspunkt', 'abendlicht', 'hinein']);
const hlCache = new WeakMap();
function hlQuellen(K, V, vid, ort) {
  let c = hlCache.get(K); if (!c) hlCache.set(K, (c = {}));
  const key = `${vid}|${ort}`;
  if (c[key]) return c[key];
  const varTexte = A(V[vid]?.highlights).map((h) => hlNorm(typeof h === 'string' ? h : h.titel));
  const varWorte = [...new Set(varTexte.flatMap(hlTok))].filter((w) => w.length >= 5 && !HL_ALLG.has(w));
  const kat = (K.aktVon[ort] || []).filter((a) => a.highlight).map((a) => { const kopf = hlTok(S(a.titel).split(/[,:(]/)[0]); return { kopf, lang: kopf.filter((w) => w.length >= 10) }; });
  return (c[key] = { varTexte, varWorte, kat });
}
function istHighlight(K, V, vid, ort, titel) {
  const tok = hlTok(titel);
  if (!tok.length) return false;
  const q = hlQuellen(K, V, vid, ort);
  const set = new Set(tok);
  if (tok.length >= 2 && q.varTexte.some((h) => tok.every((w) => h.includes(w)))) return true;
  if (tok.some((w) => w.length >= 5 && !HL_ALLG.has(w) && q.varWorte.some((h) => w === h || (h.length >= 6 && w.startsWith(h)) || (w.length >= 6 && h.startsWith(w))))) return true;
  return q.kat.some((k) => (k.kopf.length && k.kopf.every((w) => set.has(w))) || k.lang.some((w) => set.has(w)));
}

export function berechne(K, p, V = {}) {
  const start = startDatum(p);
  const N = p.stationen.reduce((s, x) => s + (x.naechte || 0), 0);
  const soll = sollNaechte(p);
  const R = { id: p.id, titel: p.name, start, naechte: N, sollNaechte: soll, flug: null, stationen: [], transfers: [], tage: [], pruefung: null, buchen: [], leer: !p.stationen.length };
  const datum = (nr) => (start ? addDays(start, nr) : null);
  const f = p.flug || {};
  const first = p.stationen[0], last = p.stationen[p.stationen.length - 1];
  // Flug-Empfehlung
  let anAp = f.gebucht ? f.an?.flughafen : '', abAp = f.gebucht ? f.ab?.flughafen : '';
  let empf = null;
  if (first && last) {
    const b1 = besterFlughafen(K, first.ort), b2 = besterFlughafen(K, last.ort);
    if (b1 && b2) {
      const rund = b1.f.id === b2.f.id;
      const zur = rund ? 0 : flughafenWeg(K, b1.f.id, last.ort)?.dauer_min || 0;
      empf = { art: rund ? 'rund' : 'gabel', an: b1.f.id, ab: b2.f.id, anName: b1.f.name, abName: b2.f.name, spart_min: zur,
        text: rund ? `Eure Route beginnt und endet in der Nähe von ${b1.f.name}. Ein normaler Hin- und Rückflug nach ${b1.f.name} passt deshalb gut.`
          : `Fliegt nach ${b1.f.name} hinein und aus ${b2.f.name} wieder heraus (Gabelflug). So spart ihr euch den Rückweg von ${K.orte[last.ort]?.name} nach ${K.orte[first.ort]?.name}, ${stdText(zur)} Fahrt.` };
      if (p.flugWunsch?.text && p.flugWunsch.an === empf.an && p.flugWunsch.ab === empf.ab) empf.text = p.flugWunsch.text;
      if (!f.gebucht) { anAp = empf.an; abAp = empf.ab; }
    }
  }
  R.flug = { gebucht: !!f.gebucht, an: { ...(f.an || {}), flughafen: anAp }, ab: { ...(f.ab || {}), flughafen: abAp }, empfehlung: empf };

  // Stationen
  let tag = 1;
  p.stationen.forEach((s, i) => {
    const o = ortDaten(K, V, s.ort, p.basis?.v);
    R.stationen.push({ uid: s.uid, ort: s.ort, o, i, naechte: s.naechte, ankunftTag: tag, abreiseTag: tag + s.naechte, checkin: datum(tag), checkout: datum(tag + s.naechte) });
    tag += s.naechte;
  });
  // Transfers
  const anW = first && anAp ? flughafenWeg(K, anAp, first.ort) : null;
  const abW = last && abAp ? flughafenWeg(K, abAp, last.ort) : null;
  if (first && anAp) R.transfers.push({ tag: 1, datum: datum(1), flughafen: 'an', von: null, nach: first.ort, apName: K.flug[anAp]?.name, art: anW?.weg?.art === 'flug' ? 'flug' : 'auto', titel: anW?.weg?.art === 'flug' ? `Inlandsflug, dann weiter nach ${K.orte[first.ort]?.name}` : 'Grab-Auto oder Abholung', dauer_min: anW?.dauer_min ?? 60, text: anW?.text || '', buchen: anW?.weg?.art === 'flug' ? anW.weg.buchen : 'Grab-App vor dem Terminal, oder Abholung über die Unterkunft.', url: anW?.weg?.url || '', optionen: [] });
  R.stationen.forEach((st, i) => {
    if (i === R.stationen.length - 1) return;
    const nx = R.stationen[i + 1];
    const w = weg(K, st.ort, nx.ort, p.stationen[i].weiter);
    R.transfers.push({ tag: st.abreiseTag, datum: datum(st.abreiseTag), von: st.ort, nach: nx.ort, stUid: st.uid, ...w });
  });
  if (last && abAp) R.transfers.push({ tag: N + 1, datum: datum(N + 1), flughafen: 'ab', von: last.ort, nach: null, apName: K.flug[abAp]?.name, art: abW?.weg?.art === 'flug' ? 'flug' : 'auto', titel: abW?.weg?.art === 'flug' ? 'Inlandsflug zum Abflughafen' : 'Grab-Auto zum Flughafen', dauer_min: abW?.dauer_min ?? 60, text: abW?.text || '', buchen: abW?.weg?.art === 'flug' ? abW.weg.buchen : 'Grab-App, oder Fahrer über die Unterkunft.', url: abW?.weg?.url || '', optionen: [] });

  // Tage
  R.tage.push({ nr: 0, key: 'abflug', datum: datum(0), ort: null, typ: 'abflug', items: [], zeit_min: 0, frei_min: 0, warnungen: [] });
  const anZeit = f.gebucht ? hhmm(f.an?.zeit) : null, abZeit = f.gebucht ? hhmm(f.ab?.zeit) : null;
  R.stationen.forEach((st, si) => {
    for (let j = 0; j < st.naechte; j++) {
      const nr = st.ankunftTag + j, key = `${st.uid}:${j}`;
      let typ = 'voll', transfer = null, frei = TAG_MIN;
      if (j === 0 && si === 0) {
        typ = 'ankunft'; transfer = R.transfers.find((t) => t.flughafen === 'an') || null;
        const ank = anZeit != null ? anZeit + 60 + (transfer?.dauer_min || 60) : 13 * 60;
        frei = Math.max(0, 20 * 60 - ank - 90);
        frei = Math.min(frei, 300);
      } else if (j === 0) {
        typ = 'reise'; transfer = R.transfers.find((t) => t.tag === nr && t.nach === st.ort && !t.flughafen) || null;
        frei = Math.max(0, TAG_MIN - (transfer?.dauer_min || 0) - 60);
      }
      R.tage.push(tagMit(K, p, V, { nr, key, datum: datum(nr), ort: st.ort, stUid: st.uid, st, j, typ, transfer, frei_min: frei }));
    }
  });
  if (last) {
    const t = R.transfers.find((x) => x.flughafen === 'ab');
    let frei = 360 - (t?.dauer_min > 90 ? t.dauer_min - 90 : 0);
    if (abZeit != null) { const z = abZeit < 300 ? abZeit + 1440 : abZeit; frei = Math.max(0, Math.min(TAG_MIN, z - 180 - (t?.dauer_min || 60) - 8 * 60)); }
    R.tage.push(tagMit(K, p, V, { nr: N + 1, key: 'abreise', datum: datum(N + 1), ort: last.ort, stUid: last.uid, st: R.stationen[R.stationen.length - 1], j: last.naechte, typ: 'abreise', transfer: t || null, frei_min: Math.max(0, frei) }));
  }
  for (const t of R.tage) {
    const o = t.ort ? ortDaten(K, V, t.ort, p.basis?.v) : null;
    const vt = t.quelle ? V[t.quelle.v]?.tage.find((x) => x.nr === t.quelle.tag) : null;
    t.vtag = vt || null;
    t.oname = o?.name || '';
    const gen = t.typ === 'abflug' ? 'Abflug in Deutschland' : t.typ === 'abreise' ? `Abschied von ${o?.name}` : t.typ === 'ankunft' ? `Ankommen in ${o?.name}` : t.typ === 'reise' ? `Weiter nach ${o?.name}` : `Ein Tag in ${o?.name}`;
    t.titel = S(p.tage[t.key]?.titel) || (vt && !t.angepasst ? vt.titel : '') || (vt && t.items.some((x) => x.typ === 'v') ? vt.titel : '') || gen;
    t.foto = vt?.foto || '';
  }
  R.basis = p.basis || null;
  R.pruefung = pruefe(K, p, R);
  R.buchen = buchliste(K, p, R);
  return R;
}
function tagMit(K, p, V, t) {
  const d = p.tage[t.key] || {};
  t.notiz = S(d.notiz);
  t.quelle = d.quelle || null;
  t.angepasst = !!d.angepasst;
  t.items = A(d.items).map((it) => {
    const base = { uid: it.uid, zeit: S(it.zeit), akt: null, anfahrt_min: 0, wie: '', highlight: false, kategorie: null, fremd: false };
    if (it.eigen) return { ...base, typ: 'eigen', titel: S(it.eigen.titel), text: S(it.eigen.text), tipp: '', ort: null, dauer_min: num(it.eigen.dauer_min) || 60 };
    if (it.v) return { ...base, typ: 'v', highlight: istHighlight(K, V, it.v.vid || d.quelle?.v || p.basis?.v, t.ort, it.v.titel), titel: it.v.titel, text: it.v.text, tipp: it.v.tipp, ort: it.v.ort, dauer_min: num(it.dauer_min) || 90 };
    const a = K.akt[it.akt]; if (!a) return null;
    const x = aktAb(a, t.ort);
    return { ...base, typ: 'akt', akt: a, titel: a.titel, text: a.text, tipp: a.tipp, ort: a.lat != null ? { name: a.titel, gmaps: a.gmaps, lat: a.lat, lng: a.lng } : (a.gmaps ? { name: a.titel, gmaps: a.gmaps } : null), dauer_min: aktDauer(a, t.ort), anfahrt_min: x?.anfahrt_min ?? 0, wie: x?.wie || '', highlight: a.highlight, kategorie: a.kategorie, fremd: !x };
  }).filter(Boolean);
  t.zeit_min = t.items.reduce((s, x) => s + x.dauer_min, 0);
  t.warnungen = [];
  return t;
}

// ---------- Prüfung ----------
export function pruefe(K, p, R) {
  const P = [];
  const add = (stufe, titel, text, ziel = null, aktion = null) => P.push({ stufe, titel, text, ziel, aktion });
  const ST = R.stationen;
  if (!ST.length) { add('achtung', 'Noch keine Orte', 'Fügt eure ersten Orte hinzu, dann rechnet der Baukasten Wege, Tage und Bewertung aus.', { ansicht: 'route' }); return { punkte: P, noten: [], gesamt: { wort: 'Noch leer', text: 'Fangt mit einem Ort an.', wert: 0 } }; }

  // 1. Nächte
  const diff = R.sollNaechte - R.naechte;
  if (diff > 0) add('achtung', `Noch ${diff} ${diff === 1 ? 'Nacht' : 'Nächte'} frei`, `Eure Reise hat ${R.sollNaechte} Nächte im Land, verplant sind ${R.naechte}. Verlängert einen Ort oder nehmt einen dazu.`, { ansicht: 'route' });
  else if (diff < 0) add('achtung', `${-diff} ${diff === -1 ? 'Nacht' : 'Nächte'} zu viel`, `Verplant sind ${R.naechte} Nächte, die Reise hat aber nur ${R.sollNaechte}. Kürzt einen Ort.`, { ansicht: 'route' });
  // 2. Aufenthaltsdauer
  for (const s of ST) {
    if (!s.o) continue;
    if (s.naechte < s.o.min) add('achtung', `${s.o.name}: eher zu kurz`, `Für ${s.o.name} empfehlen wir mindestens ${s.o.min} ${s.o.min === 1 ? 'Nacht' : 'Nächte'}, ideal ${s.o.ideal}. Mit ${s.naechte} ${s.naechte === 1 ? 'Nacht' : 'Nächten'} bleibt nach der Anreise kaum Zeit.`, { ansicht: 'route', uid: s.uid }, { typ: 'naechte', uid: s.uid, wert: s.o.ideal });
    else if (s.naechte > s.o.max) add('hinweis', `${s.o.name}: recht lang`, `${s.naechte} Nächte sind für ${s.o.name} großzügig. Wenn ihr mehr sehen wollt, passt hier gut ein weiterer Ort hinein.`, { ansicht: 'route', uid: s.uid });
  }
  // 3. Doppelte Orte
  const seen = {};
  ST.forEach((s) => { if (seen[s.ort] != null && seen[s.ort] !== s.i - 1) add('achtung', `${s.o?.name} kommt zweimal vor`, `Ihr kommt zweimal nach ${s.o?.name}. Meist ist es einfacher, beide Aufenthalte zusammenzulegen und von dort Ausflüge zu machen.`, { ansicht: 'route', uid: s.uid }); seen[s.ort] = s.i; });
  ST.forEach((s, i) => { if (i && ST[i - 1].ort === s.ort) add('hinweis', `${s.o?.name} zweimal hintereinander`, 'Zwei Aufenthalte am selben Ort direkt nacheinander lassen sich zu einem zusammenfassen.', { ansicht: 'route', uid: s.uid }, { typ: 'zusammen', uid: s.uid }); });
  // 4. Hin und her
  let zick = 0;
  for (let i = 1; i < ST.length - 1; i++) {
    const a = ST[i - 1].o, b = ST[i].o, c = ST[i + 1].o; if (!a || !b || !c) continue;
    const d1 = km(a, b), d2 = km(b, c), d3 = km(a, c);
    if (d1 > 90 && d2 > 90 && d3 < Math.max(d1, d2) * 0.6) {
      zick++;
      add('achtung', 'Hin und wieder zurück', `Von ${a.name} geht es nach ${b.name} und danach fast den ganzen Weg zurück nach ${c.name}. ${b.name} passt besser an den Anfang oder ans Ende dieses Abschnitts.`, { ansicht: 'route', uid: ST[i].uid });
    }
  }
  // 5. Beste Reihenfolge
  const cost = (order) => { let s = 0; for (let i = 0; i < order.length - 1; i++) s += weg(K, order[i].ort, order[i + 1].ort).dauer_min; s += endKosten(K, R, order); return s; };
  const ist = cost(p.stationen);
  let bestOrder = null, bestCost = ist;
  if (p.stationen.length >= 3 && p.stationen.length <= 8) {
    for (const perm of perms(p.stationen)) { const c = cost(perm); if (c < bestCost - 1) { bestCost = c; bestOrder = perm; } }
  }
  const ersparnis = ist - bestCost;
  if (bestOrder && ersparnis >= 90) add(ersparnis >= 180 ? 'achtung' : 'hinweis', 'Kürzere Reihenfolge möglich', `In der Reihenfolge ${bestOrder.map((s) => K.orte[s.ort]?.name).join(' → ')} seid ihr ${stdText(ersparnis)} weniger unterwegs.`, { ansicht: 'route' }, { typ: 'reihenfolge', order: bestOrder.map((s) => s.uid), label: 'Reihenfolge übernehmen' });
  // 6. Lange Fahrtage, viele Ortswechsel
  for (const t of R.transfers) if (!t.flughafen && t.dauer_min >= 420) add('hinweis', `Langer Reisetag: Tag ${t.tag}`, `Von ${K.orte[t.von]?.name} nach ${K.orte[t.nach]?.name} seid ihr ${stdText(t.dauer_min)} unterwegs.${t.optionen?.some((o) => o.dauer_min < t.dauer_min - 90) ? ' Es gibt eine schnellere Möglichkeit, schaut bei der Strecke unter „Wie?“.' : ''}`, { ansicht: 'route', uid: t.stUid });
  let kurzFolge = 0;
  for (let i = 0; i < ST.length - 1; i++) if (ST[i].naechte === 1 && ST[i + 1].naechte === 1) kurzFolge++;
  if (kurzFolge) add('hinweis', 'Viele Ortswechsel hintereinander', 'Zweimal nacheinander nur eine Nacht heißt: jeden Tag packen. Wenn möglich, eine Nacht mehr an einem der Orte.', { ansicht: 'route' });
  // 7. Flughäfen
  if (R.flug.gebucht) {
    const an = R.transfers.find((t) => t.flughafen === 'an'), ab = R.transfers.find((t) => t.flughafen === 'ab');
    if (an && an.dauer_min > 240) add('achtung', 'Erster Ort weit vom Ankunftsflughafen', `Vom Flughafen ${an.apName} bis ${K.orte[an.nach]?.name} sind es ${stdText(an.dauer_min)} Nach dem langen Flug ist ein näherer erster Ort angenehmer.`, { ansicht: 'route' });
    if (ab && ab.dauer_min > 240) add('achtung', 'Letzter Ort weit vom Abflughafen', `Von ${K.orte[ab.von]?.name} bis zum Flughafen ${ab.apName} sind es ${stdText(ab.dauer_min)} Plant den letzten Ort näher am Abflughafen oder fliegt von einem anderen Flughafen zurück.`, { ansicht: 'route' });
    const az = hhmm(p.flug.ab?.zeit); if (az != null && az < 300) add('hinweis', 'Rückflug kurz nach Mitternacht', 'Der Rückflug startet nachts. Der Baukasten plant den Vortag als Abreisetag; für die letzte Nacht braucht ihr kein Zimmer, fragt nach einem späten Check-out.', { ansicht: 'tage', key: 'abreise' });
  }
  // 8. Tage
  let voll = 0, leer = 0, zuVoll = 0;
  const aktTage = {};
  for (const t of R.tage) {
    if (t.typ === 'abflug') continue;
    for (const it of t.items) if (it.akt) (aktTage[it.akt.id] ||= []).push(t.nr);
    if (t.zeit_min > t.frei_min + 45 && t.items.length && (t.angepasst || !t.quelle)) {
      zuVoll++;
      const w = `Tag ${t.nr} ist zu voll`;
      t.warnungen.push({ stufe: 'achtung', text: `Programm ${stdText(t.zeit_min)}, Zeit ${stdText(t.frei_min)}` });
      add('achtung', w, `Geplant sind ${stdText(t.zeit_min)} Programm, an diesem ${t.typ === 'voll' ? 'Tag' : t.typ === 'reise' ? 'Reisetag' : t.typ === 'ankunft' ? 'Ankunftstag' : 'Abreisetag'} bleiben aber nur ${stdText(t.frei_min)} Verschiebt etwas auf einen anderen Tag.`, { ansicht: 'tage', key: t.key });
    } else if (t.typ === 'voll' && t.zeit_min > ANGENEHM + 60 && (t.angepasst || !t.quelle)) { voll++; t.warnungen.push({ stufe: 'hinweis', text: 'Ein voller Tag' }); }
    if (t.typ === 'voll' && !t.items.length) leer++;
    if (t.datum) for (const it of t.items) if (it.akt?.geschlossen?.includes(WD[t.datum.getUTCDay()])) {
      t.warnungen.push({ stufe: 'achtung', text: `${it.akt.titel}: ${WD[t.datum.getUTCDay()]} geschlossen` });
      add('achtung', `Tag ${t.nr}: ${it.akt.titel} geschlossen`, `${it.akt.titel} ist ${wdLang(t.datum)}s geschlossen. Tauscht den Tag mit einem anderen.`, { ansicht: 'tage', key: t.key });
    }
    if ((t.typ === 'reise' || t.typ === 'ankunft') && t.items.some((it) => it.akt?.tageszeit === 'morgens')) {
      const it = t.items.find((x) => x.akt?.tageszeit === 'morgens');
      add('hinweis', `Tag ${t.nr}: ${it.akt.titel}`, `Das ist am schönsten morgens. Am ${t.typ === 'ankunft' ? 'Ankunftstag' : 'Reisetag'} seid ihr morgens noch unterwegs; ein voller Tag passt besser.`, { ansicht: 'tage', key: t.key });
    }
    for (const it of t.items) if (it.fremd) add('hinweis', `Tag ${t.nr}: ${it.akt.titel}`, `Diese Aktivität gehört eigentlich zu einem anderen Ort.`, { ansicht: 'tage', key: t.key });
  }
  for (const [id, tg] of Object.entries(aktTage)) if (tg.length > 1) add('hinweis', `${K.akt[id].titel} doppelt`, `Steht an Tag ${tg.join(' und ')} im Plan.`, { ansicht: 'tage', key: R.tage.find((t) => t.nr === tg[1])?.key });
  if (leer) add('hinweis', `${leer} ${leer === 1 ? 'freier Tag' : 'freie Tage'}`, 'Freie Tage zum Bummeln sind schön. Wer mag, findet bei jedem Tag Vorschläge oder lässt die Tage automatisch füllen.', { ansicht: 'tage', key: R.tage.find((t) => t.typ === 'voll' && !t.items.length)?.key }, { typ: 'fuellen', label: 'Freie Tage füllen' });
  const volle = R.tage.filter((t) => t.typ === 'voll');
  const ruhig = volle.filter((t) => t.zeit_min <= 300).length;
  if (volle.length >= 8 && !ruhig) add('hinweis', 'Kein ruhiger Tag dabei', 'Bei zwei Wochen tut ein Tag mit wenig Programm gut, etwa am Strand, im Café oder am Pool.', { ansicht: 'tage' });

  // Noten
  const transferMin = R.transfers.reduce((s, t) => s + (t.dauer_min || 0), 0);
  const tageN = Math.max(1, R.tage.length - 1);
  const share = transferMin / (tageN * TAG_MIN);
  const fluss = clamp(100 - ersparnis / 4 - zick * 22 - Object.values(seen).length * 0 - P.filter((x) => /zweimal/.test(x.titel)).length * 20);
  const fahr = clamp(100 - Math.max(0, share - 0.07) * 330);
  const progTage = volle.filter((t) => t.items.length);
  const avg = progTage.length ? progTage.reduce((s, t) => s + t.zeit_min, 0) / progTage.length : 0;
  const tempo = clamp(100 - zuVoll * 18 - voll * 6 - leer * 4 - (avg > 540 ? (avg - 540) / 6 : 0) - (!ruhig && volle.length >= 8 ? 8 : 0));
  const hl = R.tage.reduce((s, t) => s + t.items.filter((x) => x.akt?.highlight).length + (t.quelle && t.items.some((x) => x.typ === 'v') && t.typ !== 'abreise' ? 1 : 0), 0);
  const cats = new Set(R.tage.flatMap((t) => t.items.map((x) => x.akt?.kategorie).filter(Boolean)));
  const kur = R.tage.some((t) => t.items.some((x) => x.typ === 'v'));
  const erlebnis = clamp((hl / Math.max(1, tageN * 0.55)) * 75 + (kur ? 25 : cats.size * 5));
  const noten = [
    { id: 'fluss', label: 'Reisefluss', wert: Math.round(fluss), text: zick ? 'Es gibt Umwege auf der Route.' : ersparnis >= 90 ? `Eine andere Reihenfolge spart ${stdText(ersparnis)}` : 'Die Route läuft ohne Umwege.' },
    { id: 'fahr', label: 'Fahrzeit', wert: Math.round(fahr), text: `Insgesamt ${stdText(transferMin)} unterwegs, etwa ${Math.round(share * 100)} % der Tageszeit.` },
    { id: 'tempo', label: 'Tempo', wert: Math.round(tempo), text: zuVoll ? `${zuVoll} ${zuVoll === 1 ? 'Tag ist' : 'Tage sind'} zu voll.` : progTage.length ? `Im Schnitt ${stdText(avg)} Programm an vollen Tagen.` : 'Noch keine Tage geplant.' },
    { id: 'erlebnis', label: 'Erlebnis', wert: Math.round(erlebnis), text: kur ? `${R.tage.filter((t) => t.items.length && t.typ !== 'abflug').length} von ${tageN} Tagen mit Programm, viele davon mit einem Höhepunkt.` : `${hl} ${hl === 1 ? 'Höhepunkt' : 'Höhepunkte'}, ${cats.size} verschiedene Arten von Erlebnissen.` },
  ];
  const ernst = P.filter((x) => x.stufe === 'achtung').length;
  const ges = Math.round(noten[0].wert * 0.3 + noten[1].wert * 0.25 + noten[2].wert * 0.25 + noten[3].wert * 0.2) - ernst * 4;
  const wort = ges >= 85 ? 'Richtig stimmig' : ges >= 72 ? 'Gut machbar' : ges >= 58 ? 'Etwas sportlich' : 'Noch nicht rund';
  const text = !ernst && ges >= 85 ? 'Die Route ist schlüssig, die Wege sind kurz und die Tage gut gefüllt. So kann es losgehen.'
    : ernst ? `Es gibt noch ${ernst} ${ernst === 1 ? 'Punkt' : 'Punkte'}, die ihr euch ansehen solltet. Mit den Knöpfen bei den Hinweisen geht das schnell.`
      : 'Die Reise funktioniert. Die Hinweise unten zeigen, wo sie noch runder wird.';
  if (!ernst) {
    if (!zick && ersparnis < 90) add('gut', 'Route ohne Umwege', 'Die Orte liegen in einer sinnvollen Reihenfolge.');
    if (!zuVoll && progTage.length) add('gut', 'Tage gut machbar', 'Kein Tag ist überladen.');
    if (diff === 0) add('gut', 'Alle Nächte verplant', `${R.naechte} Nächte, passend zur Reisedauer.`);
  }
  const order = { achtung: 0, hinweis: 1, gut: 2 };
  P.sort((a, b) => order[a.stufe] - order[b.stufe]);
  return { punkte: P, noten, gesamt: { wort, text, wert: clamp(ges) }, ersparnis, bestOrder: bestOrder?.map((s) => s.uid) || null };
}
const wdLang = (d) => ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][d.getUTCDay()];
function endKosten(K, R, order) {
  if (!order.length) return 0;
  const f = R.flug;
  if (f.gebucht && f.an.flughafen && f.ab.flughafen) return (flughafenWeg(K, f.an.flughafen, order[0].ort)?.dauer_min || 0) + (flughafenWeg(K, f.ab.flughafen, order[order.length - 1].ort)?.dauer_min || 0);
  return (besterFlughafen(K, order[0].ort)?.w.dauer_min || 0) + (besterFlughafen(K, order[order.length - 1].ort)?.w.dauer_min || 0);
}
function* perms(arr) {
  if (arr.length <= 1) { yield arr.slice(); return; }
  for (let i = 0; i < arr.length; i++) { const rest = arr.slice(0, i).concat(arr.slice(i + 1)); for (const p of perms(rest)) yield [arr[i], ...p]; }
}

// ---------- Buchungsliste ----------
function buchliste(K, p, R) {
  const B = [];
  const fd = (d) => (d ? `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.` : '');
  if (!R.flug.gebucht) B.push({ was: R.flug.empfehlung?.art === 'gabel' ? `Gabelflug: hin nach ${R.flug.empfehlung.anName}, zurück ab ${R.flug.empfehlung.abName}` : `Flug nach ${R.flug.empfehlung?.anName || 'Vietnam'} und zurück`, wann: 'sobald der Termin steht', wo: 'Google Flights oder Skyscanner, dann direkt bei der Airline', url: 'https://www.google.com/travel/flights' });
  for (const s of R.stationen) B.push({ was: `Unterkunft in ${s.o?.name}: ${s.naechte} ${s.naechte === 1 ? 'Nacht' : 'Nächte'}${s.checkin ? ` (${fd(s.checkin)} bis ${fd(s.checkout)})` : ` (Tag ${s.ankunftTag} bis ${s.abreiseTag})`}`, wann: 'früh, für den Mai drei bis vier Monate vorher', wo: s.o?.wohnen || '', url: '' });
  for (const t of R.transfers) {
    if (t.flughafen) continue;
    const steps = t.schritte?.length ? t.schritte : [t];
    for (const s of steps) if (['zug', 'flug', 'boot', 'bus'].includes(s.art) || /Fahrer/i.test(s.titel || '')) B.push({ was: `Tag ${t.tag}: ${s.titel || s.art} ${K.orte[s.von]?.name} → ${K.orte[s.nach]?.name}`, wann: s.art === 'flug' ? 'mit den Langstreckenflügen' : s.art === 'zug' ? 'etwa vier Wochen vorher' : 'ein paar Tage vorher', wo: s.buchen || '', url: s.url || '' });
  }
  for (const t of R.tage) for (const it of t.items) if (it.akt && !it.akt.selbst) B.push({ was: `Tag ${t.nr}: ${it.akt.titel}`, wann: 'einige Wochen vorher', wo: it.akt.wie_organisieren, url: '' });
  return B;
}

// ---------- Tage füllen ----------
// Füllt die vollen (und auf Wunsch alle) Tage einer Station mit Tagesvorschlägen
export function fuelleStation(K, p, st, nurLeere = true) {
  const vs = K.vorschlaege[st.ort] || [];
  const used = new Set(Object.values(p.tage).flatMap((d) => A(d.items).map((x) => x.akt)).filter(Boolean));
  let vi = 0, n = 0;
  for (let j = 1; j < st.naechte; j++) {
    const key = `${st.uid}:${j}`;
    const d = p.tage[key] ||= { items: [], notiz: '' };
    if (nurLeere && d.items.length) continue;
    while (vi < vs.length && vs[vi].akt.every((a) => used.has(a))) vi++;
    let akts = vi < vs.length ? vs[vi++].akt.filter((a) => !used.has(a)) : [];
    if (!akts.length) { // Rest aus den Aktivitäten des Ortes
      const rest = (K.aktVon[st.ort] || []).filter((a) => !used.has(a.id));
      let s = 0; akts = [];
      for (const a of rest) { const du = aktDauer(a, st.ort); if (s + du <= ANGENEHM) { akts.push(a.id); s += du; } if (s > 360) break; }
    }
    if (!akts.length) continue;
    d.items = akts.map((a) => ({ uid: uid(), akt: a })); akts.forEach((a) => used.add(a)); n++;
  }
  return n;
}
export function fuelleAlle(K, p, nurLeere = true) { let n = 0; for (const s of p.stationen) n += fuelleStation(K, p, s, nurLeere); return n; }

// Beste Einfügeposition für einen neuen Ort (geringster Umweg)
export function bestePosition(K, p, ort) {
  const S_ = p.stationen;
  if (!S_.length) return 0;
  let best = S_.length, bc = Infinity;
  for (let i = 0; i <= S_.length; i++) {
    const a = S_[i - 1]?.ort, b = S_[i]?.ort;
    const c = (a ? weg(K, a, ort).dauer_min : 0) + (b ? weg(K, ort, b).dauer_min : 0) - (a && b ? weg(K, a, b).dauer_min : 0);
    if (c < bc - 1) { bc = c; best = i; }
  }
  return best;
}

// Tagesübersicht als Datumsschreibweise
export function tagLabel(t) {
  if (!t.datum) return `Tag ${t.nr}`;
  return `Tag ${t.nr} · ${WD[t.datum.getUTCDay()]} ${String(t.datum.getUTCDate()).padStart(2, '0')}.${String(t.datum.getUTCMonth() + 1).padStart(2, '0')}.`;
}
export { isoDate };
