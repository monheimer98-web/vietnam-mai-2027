// Gemeinsame Helfer für Website (Browser) und Build/PDF (Node).
// Keine Abhängigkeiten, keine DOM-Zugriffe.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Text ----------
export function S(x) {
  if (x == null) return '';
  if (typeof x === 'string') return x.trim();
  if (typeof x === 'number' || typeof x === 'boolean') return String(x);
  if (Array.isArray(x)) return x.map(S).filter(Boolean).join('\n\n');
  if (typeof x === 'object') return S(x.text ?? x.titel ?? '');
  return '';
}
export function A(x) {
  if (x == null || x === '') return [];
  return (Array.isArray(x) ? x : [x]).filter((e) => e != null && e !== '');
}
const isUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim());
export const safeUrl = (u) => (isUrl(u) ? u.trim() : '');

// Inline-Auszeichnung: **fett**, *kursiv*, [Text](https://…)
export function inline(s) {
  let h = esc(S(s));
  h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`);
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return h.replace(/\n/g, '<br>');
}
export function paras(s, cls = '') {
  const t = S(s);
  if (!t) return '';
  return t.split(/\n\s*\n/).map((p) => `<p${cls ? ` class="${cls}"` : ''}>${inline(p)}</p>`).join('');
}
export function slug(s) {
  return S(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
}

// ---------- Kategorien & Verkehrsmittel ----------
export const CATS = {
  stadt: { label: 'Stadt & Leben', color: '#B3262E', icon: 'stadt' },
  kultur: { label: 'Kultur & Tempel', color: '#9B4A72', icon: 'kultur' },
  aussicht: { label: 'Aussicht', color: '#A87A2A', icon: 'aussicht' },
  natur: { label: 'Natur', color: '#1F6B5C', icon: 'natur' },
  tiere: { label: 'Tiere', color: '#5A7D2E', icon: 'tiere' },
  boot: { label: 'Boot', color: '#2A6A8C', icon: 'boot' },
  zug: { label: 'Zug', color: '#33475B', icon: 'zug' },
  essen: { label: 'Essen', color: '#C2602F', icon: 'essen' },
};
const CAT_ALIAS = { strand: 'natur', meer: 'natur', markt: 'essen', tempel: 'kultur', museum: 'kultur', berg: 'aussicht', aussichtspunkt: 'aussicht', hoehle: 'natur', höhle: 'natur', schiff: 'boot', bahn: 'zug', city: 'stadt' };
export const normCat = (k) => { const c = slug(k).replace(/-/g, ''); return CATS[c] ? c : (CAT_ALIAS[c] || 'stadt'); };

export const MODES = {
  zug: { label: 'Zug', color: '#33475B', icon: 'zug' },
  flug: { label: 'Flug', color: '#B3262E', icon: 'flug' },
  boot: { label: 'Boot', color: '#2A6A8C', icon: 'boot' },
  auto: { label: 'Auto', color: '#8A6A3F', icon: 'auto' },
  bus: { label: 'Bus', color: '#8A6A3F', icon: 'bus' },
  grab: { label: 'Grab', color: '#8A6A3F', icon: 'auto' },
  fuss: { label: 'Zu Fuß', color: '#5F6B66', icon: 'fuss' },
};
const MODE_ALIAS = { fahrer: 'auto', taxi: 'grab', wagen: 'auto', faehre: 'boot', fähre: 'boot', schiff: 'boot', schnellboot: 'boot', flugzeug: 'flug', bahn: 'zug', nachtzug: 'zug', zufuss: 'fuss', fuß: 'fuss', laufen: 'fuss', limousine: 'bus', minibus: 'bus' };
export const normMode = (k) => { const c = slug(k).replace(/-/g, ''); return MODES[c] ? c : (MODE_ALIAS[c] || 'auto'); };

// Feine Strich-Icons (24er Raster)
const P = {
  zug: '<rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l-2 2M15 20l2 2M8 16l-1 4h10l-1-4"/><circle cx="9" cy="13" r=".6"/><circle cx="15" cy="13" r=".6"/>',
  flug: '<path d="M10.5 3.5c0-.8.7-1.5 1.5-1.5s1.5.7 1.5 1.5V9l7.5 4.5v2l-7.5-2.3v4.6l2.5 1.8v1.6L12 20.3l-4 .9v-1.6l2.5-1.8v-4.6L3 15.5v-2L10.5 9z"/>',
  boot: '<path d="M3 15h18l-2.5 4.5h-13z"/><path d="M6 15V9h8l3 6M10 9V5"/><path d="M2 21.5c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1"/>',
  auto: '<path d="M4 16v-3.5L6.2 7h11.6L20 12.5V16z"/><path d="M4 12.5h16"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
  bus: '<rect x="4" y="3.5" width="16" height="14" rx="2.5"/><path d="M4 11h16M7 20.5v-3M17 20.5v-3"/><circle cx="8" cy="14.5" r=".7"/><circle cx="16" cy="14.5" r=".7"/>',
  fuss: '<circle cx="13" cy="4" r="1.8"/><path d="M10 21l2-6 3 3v3M9 12l2-4.5 4 1.5 2 3.5M11 7.5L8 9.5 7 13"/>',
  stadt: '<path d="M3 21h18M5 21V9l5-3v15M10 21V4l6 3v14M16 21v-9l4 2v7"/><path d="M7 12h1M7 15h1M12 9h2M12 12h2M12 15h2"/>',
  kultur: '<path d="M12 2.5l1.5 2h-3zM6 8c2 0 4-1.5 6-3.5C14 6.5 16 8 18 8M4.5 13c2.5 0 5-2 7.5-4.5 2.5 2.5 5 4.5 7.5 4.5M7 13v8M17 13v8M3 21h18M10 21v-4h4v4"/>',
  aussicht: '<path d="M2 20l6-9 4 5 3-4 7 8z"/><circle cx="17" cy="6" r="2.2"/>',
  natur: '<path d="M5 19c0-8 6-13 15-14-1 9-6 15-14 15"/><path d="M5 19l8-8"/>',
  tiere: '<ellipse cx="12" cy="16" rx="4" ry="3.5"/><circle cx="6" cy="10.5" r="1.8"/><circle cx="18" cy="10.5" r="1.8"/><circle cx="9.3" cy="6.5" r="1.8"/><circle cx="14.7" cy="6.5" r="1.8"/>',
  essen: '<path d="M3 12h18a9 9 0 0 1-18 0zM8 9c0-1.5 1-2 1-3.5M12 9c0-1.5 1-2 1-3.5M16 9c0-1.5 1-2 1-3.5"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  links: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  extern: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  karte: '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  buch: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5C7 18 10 18.5 12 20c2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
  plan: '<rect x="4" y="4.5" width="16" height="16" rx="2"/><path d="M4 9.5h16M8.5 2.5v4M15.5 2.5v4M8 14l2.5 2.5L16 12"/>',
  inhalt: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  schliessen: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  muell: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  druck: '<path d="M7 9V3.5h10V9M7 17H4.5v-7.5h15V17H17M7 14h10v6.5H7z"/>',
  hochladen: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  kalender: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  stern: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>',
  lotus: '<path d="M12 19c-4 0-8-2.5-9-6 2.5-.3 5 .5 6.5 2M12 19c4 0 8-2.5 9-6-2.5-.3-5 .5-6.5 2M12 19c-2.5-2-3.5-5-3.5-8 1.5.5 2.8 1.5 3.5 3 .7-1.5 2-2.5 3.5-3 0 3-1 6-3.5 8zM12 14c0-3 0-6 0-9.5 1.8 1.5 3 3.5 3.5 6M12 4.5c-1.8 1.5-3 3.5-3.5 6"/>',
  minus: '<path d="M5 12h14"/>',
  tauschen: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  ausloggen: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
};
export function icon(name, cls = 'ic') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || P.pin}</svg>`;
}

// ---------- Datum ----------
export const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WD_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function parseDE(s) {
  const m = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  const i = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  if (i) return new Date(Date.UTC(+i[1], +i[2] - 1, +i[3]));
  return null;
}
export const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
export const isoDate = (d) => d.toISOString().slice(0, 10);
const z = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${WD[d.getUTCDay()]}, ${z(d.getUTCDate())}.${z(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
export const fmtDateLong = (d) => `${WD_LANG[d.getUTCDay()]}, ${d.getUTCDate()}. ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const fmtShort = (d) => `${z(d.getUTCDate())}.${z(d.getUTCMonth() + 1)}.`;

// ---------- Google Maps ----------
const ptQuery = (p) => {
  if (!p) return '';
  if (typeof p === 'string') return p;
  const q = S(p.gmaps) || '';
  if (q) return q;
  if (isFinite(p.lat) && isFinite(p.lng)) return `${(+p.lat).toFixed(5)},${(+p.lng).toFixed(5)}`;
  return S(p.name);
};
export function gmapsSearch(p) {
  const q = ptQuery(p);
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}
export function gmapsDir(points) {
  const pts = points.map(ptQuery).filter(Boolean);
  if (pts.length < 2) return '';
  const o = pts[0], d = pts[pts.length - 1], w = pts.slice(1, -1).slice(0, 8);
  let u = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(o)}&destination=${encodeURIComponent(d)}`;
  if (w.length) u += `&waypoints=${encodeURIComponent(w.join('|'))}`;
  return u;
}

// ---------- Normalisierung ----------
const num = (x) => { const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : x; return Number.isFinite(n) ? n : null; };
const hasLL = (o) => o && num(o.lat) != null && num(o.lng) != null;
function normLinks(x) {
  return A(x).map((l) => (typeof l === 'string' ? { label: l.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, ''), url: l } : { label: S(l.label || l.titel || l.name), url: S(l.url || l.href) }))
    .filter((l) => isUrl(l.url)).map((l) => ({ label: l.label || l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, ''), url: l.url.trim() }));
}
function normPlace(o) {
  if (!o) return null;
  if (typeof o === 'string') return { name: o, gmaps: o, lat: null, lng: null };
  const p = { name: S(o.name || o.titel), gmaps: S(o.gmaps || o.suche || o.name), lat: num(o.lat), lng: num(o.lng ?? o.lon) };
  return p.name || p.gmaps || hasLL(p) ? p : null;
}
function normItem(x) {
  if (typeof x === 'string') return { zeit: '', titel: x, text: '', ort: null, tipp: '' };
  return { zeit: S(x.zeit || x.uhrzeit), titel: S(x.titel || x.name), text: S(x.text || x.beschreibung), ort: normPlace(x.ort), tipp: S(x.tipp) };
}
function normTitled(x) {
  if (typeof x === 'string') return { titel: '', text: x };
  return { titel: S(x.titel || x.was || x.name), text: S(x.text || x.beschreibung || x.warum) };
}
export function normVariante(raw, id) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const out = {
    id: S(v.id || id).toLowerCase() || id,
    titel: S(v.titel) || `Variante ${String(id).toUpperCase()}`,
    untertitel: S(v.untertitel), teaser: S(v.teaser), fuer_wen: S(v.fuer_wen), beste_zeit: S(v.beste_zeit),
    foto: S(v.foto || v.titelfoto),
  };
  out.buchstabe = out.id.toUpperCase();
  const bt = v.beispieltermin;
  out.beispieltermin = typeof bt === 'string' ? { abflug: bt, rueckkehr: '', hinweis: '' } : { abflug: S(bt?.abflug), rueckkehr: S(bt?.rueckkehr), hinweis: S(bt?.hinweis) };
  const an = v.anreise;
  out.anreise = an ? (typeof an === 'string' ? { art: '', hin: '', zurueck: '', warum: an, tipps: [] } : { art: S(an.art), hin: S(an.hin), zurueck: S(an.zurueck), warum: S(an.warum || an.text), tipps: A(an.tipps).map(S) }) : null;
  out.highlights = A(v.highlights).map((h) => (typeof h === 'string' ? { titel: h, text: '' } : { titel: S(h.titel || h.name), text: S(h.text) })).filter((h) => h.titel || h.text);
  out.orte = A(v.orte).map((o, i) => ({
    id: S(o.id) || slug(o.name) || `ort${i}`, name: S(o.name) || S(o.id), naechte: num(o.naechte),
    lat: num(o.lat), lng: num(o.lng ?? o.lon), einleitung: S(o.einleitung || o.text), wohnen: S(o.wohnen), foto: S(o.foto), label: S(o.label),
  }));
  let sn = 0;
  for (const o of out.orte) { o.abstecher = o.naechte === 0; o.nr = o.abstecher ? null : ++sn; }
  const ortById = Object.fromEntries(out.orte.map((o) => [o.id, o]));
  out.ortById = ortById;
  const tage = A(v.tage).map((t, i) => ({
    nr: num(t.nr) ?? i + 1, wochentag: S(t.wochentag), ort: S(t.ort), titel: S(t.titel), einleitung: S(t.einleitung || t.text),
    programm: A(t.programm).map(normItem).filter((p) => p.titel || p.text),
    unterwegs: A(t.unterwegs).map((u) => (typeof u === 'string' ? { art: 'auto', von: '', nach: '', dauer: '', wie: u, buchen: '', links: [], selbst: true } : {
      art: normMode(u.art), von: S(u.von), nach: S(u.nach), dauer: S(u.dauer), wie: S(u.wie || u.text), buchen: S(u.buchen), links: normLinks(u.links || u.link || u.url), selbst: u.selbst !== false,
    })),
    essen: A(t.essen).map((e) => (typeof e === 'string' ? { name: e, gmaps: e, was: '' } : { name: S(e.name), gmaps: S(e.gmaps || e.name), was: S(e.was || e.text), lat: num(e.lat), lng: num(e.lng) })).filter((e) => e.name),
    alternativen: A(t.alternativen).map(normTitled).filter((a) => a.titel || a.text),
    gut_zu_wissen: A(t.gut_zu_wissen).map(S).filter(Boolean),
    foto: S(t.foto),
  })).sort((a, b) => a.nr - b.nr);
  // Ort fehlt? vom Vortag übernehmen
  let last = out.orte[0]?.id || '';
  for (const t of tage) { if (!t.ort || !ortById[t.ort]) { const byName = out.orte.find((o) => o.name && t.ort && slug(o.name) === slug(t.ort)); t.ort = byName ? byName.id : last; } last = t.ort; }
  out.tage = tage;
  out.hotspots = A(v.hotspots).map((h, i) => ({
    id: S(h.id) || `hs${i}`, name: S(h.name || h.titel), ort: S(h.ort), tag: num(h.tag), kategorie: normCat(h.kategorie),
    lat: num(h.lat), lng: num(h.lng ?? h.lon), gmaps: S(h.gmaps || h.name), text: S(h.text), foto: S(h.foto),
  })).filter((h) => h.name);
  // Ohne Hotspots: aus dem Programm ableiten
  if (!out.hotspots.some(hasLL)) {
    for (const t of tage) for (const p of t.programm) if (p.ort && hasLL(p.ort)) out.hotspots.push({ id: `p${t.nr}-${slug(p.titel)}`, name: p.ort.name || p.titel, ort: t.ort, tag: t.nr, kategorie: 'stadt', lat: p.ort.lat, lng: p.ort.lng, gmaps: p.ort.gmaps, text: p.text, foto: '' });
  }
  out.vorab_buchen = A(v.vorab_buchen).map((b) => (typeof b === 'string' ? { was: b, wann: '', wo: '', url: '' } : { was: S(b.was || b.titel), wann: S(b.wann), wo: S(b.wo), url: safeUrl(S(b.url)) })).filter((b) => b.was);
  out.nicht_selbst = A(v.nicht_selbst).map((b) => (typeof b === 'string' ? { was: b, warum: '', wie: '' } : { was: S(b.was || b.titel), warum: S(b.warum), wie: S(b.wie) })).filter((b) => b.was);
  out.quellen = normQuellen(v.quellen);
  out.route = routeSegments(out, v.route);
  // Eckdaten (falls nicht geliefert: berechnet)
  let eck = A(v.eckdaten).map((e) => ({ label: S(e.label), wert: S(e.wert) })).filter((e) => e.label && e.wert);
  if (!eck.length) {
    const n = out.orte.reduce((s, o) => s + (o.naechte || 0), 0);
    const cnt = (a) => out.route.filter((r) => r.art === a).length;
    eck = [n && { label: 'Nächte im Land', wert: String(n) }, out.orte.length && { label: 'Orte', wert: String(out.orte.length) }, cnt('zug') && { label: 'Zugfahrten', wert: String(cnt('zug')) }, cnt('flug') && { label: 'Inlandsflüge', wert: String(cnt('flug')) }, cnt('boot') && { label: 'Bootsfahrten', wert: String(cnt('boot')) }].filter(Boolean);
  }
  out.eckdaten = eck.slice(0, 6);
  out.start = parseDE(out.beispieltermin.abflug) || new Date(Date.UTC(2027, 4, 15));
  return out;
}
export function normQuellen(x) {
  return A(x).map((q) => (typeof q === 'string' ? (isUrl(q) ? { titel: q.replace(/^https?:\/\/(www\.)?/, ''), url: q, abgerufen: '' } : { titel: q, url: '', abgerufen: '' }) : { titel: S(q.titel || q.name), url: safeUrl(S(q.url)), abgerufen: S(q.abgerufen) })).filter((q) => q.titel || q.url);
}

// Route: Ortswechsel aus der Tagesfolge, Verkehrsmittel aus „unterwegs“
export function routeSegments(v, explicit) {
  const byId = v.ortById;
  if (Array.isArray(explicit) && explicit.length) {
    return explicit.map((r) => ({ von: byId[S(r.von)], nach: byId[S(r.nach)], art: normMode(r.art), tag: num(r.tag) })).filter((r) => r.von && r.nach && hasLL(r.von) && hasLL(r.nach));
  }
  const segs = [];
  let prev = null;
  const seen = new Set();
  const order = v.tage.length ? v.tage.map((t) => ({ ort: t.ort, t })) : v.orte.map((o) => ({ ort: o.id, t: null }));
  for (const { ort, t } of order) {
    if (prev && ort !== prev) {
      const a = byId[prev], b = byId[ort];
      if (a && b && hasLL(a) && hasLL(b)) {
        const legs = (t?.unterwegs || []).filter((u) => ['zug', 'flug', 'boot', 'auto', 'bus', 'grab'].includes(u.art));
        const nb = slug(b.name);
        const best = legs.find((u) => u.art === 'flug') || legs.find((u) => slug(u.nach) && (nb.includes(slug(u.nach)) || slug(u.nach).includes(nb))) || legs.find((u) => u.art === 'zug') || legs[0];
        segs.push({ von: a, nach: b, art: best ? (best.art === 'grab' ? 'auto' : best.art) : 'auto', tag: t?.nr ?? null });
      }
      seen.add(ort);
    }
    prev = ort;
  }
  return segs;
}

export function normAllgemein(raw) {
  const g = raw && typeof raw === 'object' ? raw : {};
  const w = g.widmung;
  const widmung = typeof w === 'string' ? { titel: 'Frohe Weihnachten!', text: w, gruss: '' } : { titel: S(w?.titel || w?.ueberschrift) || 'Frohe Weihnachten!', text: S(w?.text || w?.absaetze), gruss: S(w?.gruss || w?.unterschrift || w?.schluss) };
  return { raw: g, widmung, reisestil: S(g.reisestil), quellen: normQuellen(g.quellen), titelfoto: S(g.titelfoto) };
}

// Kapitel aus allgemein.json in fester Reihenfolge, unbekannte Schlüssel hinten an
export const KAPITEL = [
  { key: 'reisestil', id: 'reisestil', titel: 'So reist ihr' },
  { key: 'reiseplanung', id: 'planung', titel: 'Reiseplanung Schritt für Schritt' },
  { key: 'anreise_allgemein', id: 'anreise', titel: 'Anreise und Gabelflug' },
  { key: 'unterwegs_im_land', id: 'unterwegs', titel: 'Unterwegs im Land' },
  { key: 'geld_sim_apps', id: 'geld', titel: 'Geld, SIM und Apps' },
  { key: 'einreise', id: 'einreise', titel: 'Einreise' },
  { key: 'wann_im_mai', id: 'wetter', titel: 'Vietnam im Mai' },
  { key: 'gesundheit_kurz', id: 'gesundheit', titel: 'Gesundheit' },
  { key: 'knigge', id: 'knigge', titel: 'Knigge' },
];
const SKIP = new Set(['widmung', 'quellen', 'titelfoto', 'fotos', 'bildnachweis']);
export function kapitelListe(g) {
  const raw = g.raw || {};
  const out = [];
  for (const k of KAPITEL) {
    const val = raw[k.key];
    if (val == null || (Array.isArray(val) && !val.length) || (typeof val === 'string' && !val.trim())) continue;
    out.push({ ...k, titel: (val && typeof val === 'object' && !Array.isArray(val) && S(val.titel)) || k.titel, wert: val });
  }
  for (const [key, val] of Object.entries(raw)) {
    if (SKIP.has(key) || KAPITEL.some((k) => k.key === key) || val == null || val === '') continue;
    const t = (val && typeof val === 'object' && !Array.isArray(val) && S(val.titel)) || key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    out.push({ key, id: slug(key), titel: t, wert: val });
  }
  return out;
}

// Generischer Renderer für Kapitel-Inhalte beliebiger Form
export function renderBlock(val, depth = 0) {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number') return paras(val);
  if (Array.isArray(val)) {
    if (val.every((x) => typeof x === 'string')) return `<ul class="fine-list">${val.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`;
    return val.map((x) => (typeof x === 'string' ? paras(x) : `<section class="sub">${S(x.titel || x.name) ? `<h3>${esc(S(x.titel || x.name))}</h3>` : ''}${renderBlock({ ...x, titel: undefined, name: undefined }, depth + 1)}</section>`)).join('');
  }
  if (typeof val === 'object') {
    let h = '';
    if (val.text) h += paras(val.text);
    for (const [k, v] of Object.entries(val)) {
      if (['titel', 'name', 'text', 'links', 'url', 'preis', 'preise', 'kosten'].includes(k) || v == null || v === '') continue;
      if (k === 'tipps' || k === 'hinweise') { h += `<ul class="fine-list tipps">${A(v).map((x) => `<li>${inline(S(x))}</li>`).join('')}</ul>`; continue; }
      if (typeof v === 'string') { h += depth < 2 && !['hin', 'zurueck', 'art', 'warum', 'wann', 'wo', 'wie', 'was'].includes(k) ? paras(v) : `<p><span class="k">${esc(LABEL[k] || k)}:</span> ${inline(v)}</p>`; continue; }
      h += renderBlock(v, depth + 1);
    }
    const links = normLinks(val.links || val.url);
    if (links.length) h += `<p class="linkrow">${links.map(linkBtn).join('')}</p>`;
    return h;
  }
  return '';
}
const LABEL = { hin: 'Hin', zurueck: 'Zurück', art: 'Art', warum: 'Warum', wann: 'Wann', wo: 'Wo', wie: 'Wie', was: 'Was' };
export const linkBtn = (l) => `<a class="lbtn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}${icon('extern', 'ic ic-s')}</a>`;
export { normLinks };

// Fotos: Nachweise normalisieren
const quelleAus = (u) => { const h = (u.match(/^https?:\/\/([^/]+)/i) || [])[1] || ''; return /wikimedia|wikipedia/.test(h) ? 'Wikimedia Commons' : /unsplash/.test(h) ? 'Unsplash' : /pexels/.test(h) ? 'Pexels' : /pixabay/.test(h) ? 'Pixabay' : /flickr/.test(h) ? 'Flickr' : h.replace(/^www\./, ''); };
export function normNachweis(raw) {
  const out = {};
  const put = (file, r) => {
    const f = S(file).split('/').pop();
    if (!f) return;
    out[f] = {
      caption: S(r?.bildunterschrift || r?.beschreibung_de || r?.unterschrift || r?.caption || r?.titel || r?.beschreibung),
      autor: S(r?.urheber || r?.autor || r?.fotograf || r?.author || r?.credit),
      lizenz: S(r?.lizenz || r?.license),
      lizenz_url: safeUrl(S(r?.lizenz_url || r?.license_url)),
      quelle: S(r?.quelle || r?.plattform || r?.source) || quelleAus(S(r?.url || r?.quelle_url || r?.seite || r?.link)),
      url: safeUrl(S(r?.url || r?.quelle_url || r?.seite || r?.link)),
      fokus: S(r?.fokus || r?.focus),
    };
  };
  if (Array.isArray(raw)) raw.forEach((r) => put(r?.datei || r?.file || r?.dateiname || r?.name, r));
  else if (raw && typeof raw === 'object') {
    const list = raw.fotos || raw.bilder;
    if (Array.isArray(list)) list.forEach((r) => put(r?.datei || r?.file || r?.dateiname || r?.name, r));
    else Object.entries(raw).forEach(([k, r]) => put(k, r));
  }
  return out;
}

export const nightsLabel = (o) => (o.abstecher ? 'Abstecher' : o.naechte ? `${o.naechte} ${o.naechte === 1 ? 'Nacht' : 'Nächte'}` : '');
export const creditLine = (f) => [f.autor, f.lizenz, f.quelle].filter(Boolean).join(' · ');

// Reihenfolge der Blätter-Seiten
export function readerPages(v, g) {
  const pages = [];
  if (v) {
    pages.push({ id: 'auftakt', kind: 'auftakt', titel: v.titel, kurz: 'Auftakt' });
    if (v.anreise || g?.raw?.anreise_allgemein) pages.push({ id: 'anreise', kind: 'anreise', titel: 'Anreise', kurz: 'Anreise' });
    const intro = new Set();
    for (const t of v.tage) {
      const o = v.ortById[t.ort];
      if (o && !intro.has(o.id) && (o.einleitung || o.foto)) { intro.add(o.id); pages.push({ id: `ort-${o.id}`, kind: 'ort', ort: o, titel: o.name, kurz: o.name }); }
      pages.push({ id: `tag-${t.nr}`, kind: 'tag', tag: t, titel: t.titel || `Tag ${t.nr}`, kurz: `Tag ${t.nr}` });
    }
    if (v.vorab_buchen.length || v.nicht_selbst.length) pages.push({ id: 'vorab', kind: 'vorab', titel: 'Vorab buchen', kurz: 'Vorab buchen' });
  }
  for (const k of kapitelListe(g || { raw: {} })) {
    if (v && k.key === 'anreise_allgemein') continue;
    pages.push({ id: `k-${k.id}`, kind: 'kapitel', kap: k, titel: k.titel, kurz: k.titel });
  }
  pages.push({ id: 'quellen', kind: 'quellen', titel: 'Quellen', kurz: 'Quellen' });
  pages.push({ id: 'bilder', kind: 'bilder', titel: 'Bildnachweis', kurz: 'Bildnachweis' });
  return pages;
}

// Tage für Plan/Excel: lückenlos von 0 bis Rückkehr
export function planTage(v) {
  const max = Math.max(14, ...v.tage.map((t) => t.nr));
  const byNr = new Map(v.tage.map((t) => [t.nr, t]));
  const rows = [];
  let ort = v.orte[0]?.id || '';
  for (let n = 0; n <= max + 1; n++) {
    const t = byNr.get(n);
    if (t) ort = t.ort;
    let titel = t?.titel || '';
    if (n === 0 && !t) titel = 'Abflug in Deutschland';
    if (n === max + 1 && !t) titel = 'Ankunft daheim';
    rows.push({ nr: n, ort: n === 0 || (n === max + 1 && !t) ? '' : ort, ortName: n === 0 || (n === max + 1 && !t) ? '' : (v.ortById[ort]?.name || ''), titel, tag: t || null });
  }
  return rows;
}
