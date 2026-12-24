// Stilisierte Vietnamkarte als SVG (für PDF und als Ersatz, wenn die Online-Karte nicht lädt).
// Eigene, vereinfachte Zeichnung, keine exakte Grenzdarstellung.
import { esc, MODES } from './shared.js?v=9e28eddd';

const VN_COAST = [[107.97, 21.54], [107.45, 21.27], [107.1, 20.98], [106.82, 20.72], [106.62, 20.38], [106.28, 20.0], [105.95, 19.72], [105.82, 19.3], [105.7, 18.95], [105.78, 18.72], [106.12, 18.25], [106.45, 17.78], [106.64, 17.46], [107.1, 16.97], [107.62, 16.55], [108.0, 16.28], [108.2, 16.08], [108.32, 16.12], [108.33, 15.92], [108.75, 15.42], [108.93, 14.92], [109.08, 14.4], [109.23, 13.78], [109.28, 13.12], [109.46, 12.87], [109.22, 12.6], [109.21, 12.25], [109.2, 11.78], [109.0, 11.4], [108.82, 11.12], [108.3, 10.93], [107.9, 10.7], [107.3, 10.42], [107.08, 10.35], [106.78, 10.32], [106.6, 9.92], [106.3, 9.5], [105.9, 9.12], [105.4, 8.76], [104.76, 8.58], [104.8, 9.0], [104.86, 9.6], [105.06, 10.0], [104.6, 10.36], [104.47, 10.42]];
const VN_BORDER = [[104.75, 10.65], [105.1, 10.92], [105.8, 11.0], [106.15, 11.05], [105.95, 11.6], [106.4, 11.95], [106.95, 12.1], [107.5, 12.3], [107.55, 12.8], [107.5, 13.5], [107.5, 14.1], [107.55, 14.7], [107.4, 15.2], [107.2, 15.8], [106.9, 16.2], [106.6, 16.6], [106.5, 16.97], [106.1, 17.4], [105.65, 17.9], [105.15, 18.5], [104.6, 18.9], [104.1, 19.25], [104.0, 19.5], [104.45, 19.75], [104.62, 20.15], [104.35, 20.45], [103.8, 20.62], [103.35, 20.8], [103.0, 21.05], [102.85, 21.6], [102.6, 21.9], [102.15, 22.4], [102.5, 22.75], [103.05, 22.55], [103.5, 22.75], [103.97, 22.5], [104.4, 22.75], [104.8, 22.88], [105.3, 23.3], [105.7, 23.32], [106.2, 22.98], [106.72, 22.85], [106.68, 22.4], [106.72, 22.0], [107.0, 21.83], [107.4, 21.65]];
const VIETNAM = [...VN_COAST, ...VN_BORDER];
const NEIGH = [[104.47, 10.42], [104.0, 10.58], [103.6, 10.5], [103.15, 10.95], [102.9, 11.6], [102.35, 12.2], [101.6, 12.65], [100.95, 12.7], [100.9, 13.45], [100.3, 13.4], [99.95, 12.6], [99.6, 11.2], [99.2, 10.2], [98.0, 10.0], [98.0, 25.0], [113.0, 25.0], [113.0, 22.2], [111.6, 21.6], [110.6, 21.25], [110.35, 20.75], [110.25, 20.3], [109.95, 20.45], [109.7, 21.3], [109.1, 21.55], [108.5, 21.65], ...VN_COAST];
const HAINAN = [[108.62, 19.15], [109.2, 19.82], [110.05, 20.08], [110.7, 20.02], [111.02, 19.6], [110.55, 18.78], [110.0, 18.3], [109.5, 18.22], [108.72, 18.5]];
const ISLES = [
  [[103.85, 10.45], [104.05, 10.43], [104.08, 10.05], [103.97, 9.99], [103.84, 10.3]],
  [[106.55, 8.72], [106.66, 8.74], [106.68, 8.64], [106.58, 8.64]],
  [[106.95, 20.84], [107.12, 20.8], [107.08, 20.7], [106.94, 20.72]],
  [[108.48, 15.97], [108.55, 15.96], [108.54, 15.92], [108.48, 15.93]],
];

function smooth(P, closed = true, t = 0.5) {
  const n = P.length;
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  const lim = closed ? n : n - 1;
  for (let i = 0; i < lim; i++) {
    const p0 = P[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[closed ? (i + 2) % n : Math.min(i + 2, n - 1)];
    const c1 = [p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + (closed ? 'Z' : '');
}

// v = normalisierte Variante; opts: {width, aspect (B/H), inset, numbers}
export function svgMap(v, opts = {}) {
  const W = opts.width || 800;
  const pts = v.orte.filter((o) => o.lat != null && o.lng != null);
  if (!pts.length) return '';
  let lon0 = Math.min(...pts.map((p) => p.lng)), lon1 = Math.max(...pts.map((p) => p.lng));
  let lat0 = Math.min(...pts.map((p) => p.lat)), lat1 = Math.max(...pts.map((p) => p.lat));
  const pad = opts.pad ?? 0.9;
  lon0 -= pad; lon1 += pad * 1.6; lat0 -= pad; lat1 += pad;
  const k = Math.cos(((lat0 + lat1) / 2) * Math.PI / 180);
  const aspect = opts.aspect || 0.8;
  let w = (lon1 - lon0) * k, h = lat1 - lat0;
  if (w / h < aspect) { const nw = h * aspect; const d = (nw - w) / k / 2; lon0 -= d; lon1 += d; w = nw; } else { const nh = w / aspect; const d = (nh - h) / 2; lat0 -= d; lat1 += d; h = nh; }
  const H = Math.round(W / aspect);
  const s = W / w;
  const pr = (lng, lat) => [(lng - lon0) * k * s, (lat1 - lat) * s];
  const P = (arr) => arr.map(([a, b]) => pr(a, b));
  const fs = opts.fontScale || 1;
  const uid = opts.uid || `m${v.id}`;
  let g = '';
  g += `<rect width="${W}" height="${H}" fill="url(#${uid}-sea)"/>`;
  // feine Wasserlinien
  for (let y = 18; y < H; y += 22) g += `<path d="M0 ${y} Q ${W / 4} ${y - 3} ${W / 2} ${y} T ${W} ${y}" stroke="#CFE0DA" stroke-width=".6" fill="none" opacity=".55"/>`;
  g += `<path d="${smooth(P(NEIGH))}" fill="#EDE6D6" stroke="#D8CDB6" stroke-width="1"/>`;
  g += `<path d="${smooth(P(HAINAN))}" fill="#EDE6D6" stroke="#D8CDB6" stroke-width="1"/>`;
  g += `<path d="${smooth(P(VIETNAM))}" fill="#F7F1E4" stroke="#B9A985" stroke-width="1.3" filter="url(#${uid}-sh)"/>`;
  for (const i of ISLES) g += `<path d="${smooth(P(i))}" fill="#F7F1E4" stroke="#B9A985" stroke-width=".8"/>`;
  // Nachbarländer und Meer beschriften
  const lab = (t, lng, lat, size, extra = '') => { const [x, y] = pr(lng, lat); if (x < 10 || x > W - 10 || y < 14 || y > H - 6) return ''; return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" font-size="${size * fs}" ${extra}>${t}</text>`; };
  g += `<g font-family="Inter, Helvetica, sans-serif" fill="#A89878" letter-spacing="3" text-anchor="middle">${lab('LAOS', 103.6, 19.6, 11)}${lab('LAOS', 105.9, 15.9, 11)}${lab('KAMBODSCHA', 104.9, 12.6, 11)}${lab('CHINA', 106.5, 23.6, 11)}${lab('THAILAND', 101.6, 15.6, 11)}</g>`;
  g += `<g font-family="Fraunces, Georgia, serif" font-style="italic" fill="#7FA79C" text-anchor="middle">${lab('Golf von Tonkin', 107.9, 19.4, 13)}${lab('Südchinesisches Meer', 111.0, 13.9, 14)}${lab('Golf von Thailand', 102.6, 9.6, 13)}</g>`;
  // Route
  let r = '';
  for (const seg of v.route) {
    const [x1, y1] = pr(seg.von.lng, seg.von.lat), [x2, y2] = pr(seg.nach.lng, seg.nach.lat);
    const m = MODES[seg.art] || MODES.auto;
    if (seg.art === 'flug') {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
      const cx = mx - dy * 0.22, cy = my + dx * 0.22;
      r += `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${m.color}" stroke-width="2.2" stroke-dasharray="2 6" stroke-linecap="round"/>`;
    } else if (seg.art === 'zug') {
      r += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${m.color}" stroke-width="4.5" stroke-linecap="round"/><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#fff" stroke-width="1.6" stroke-dasharray="5 5"/>`;
    } else if (seg.art === 'boot') {
      r += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${m.color}" stroke-width="2.6" stroke-dasharray="1 5" stroke-linecap="round"/>`;
    } else {
      r += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${m.color}" stroke-width="2.8" stroke-linecap="round"/>`;
    }
  }
  g += `<g>${r}</g>`;
  // Stationen
  const placed = [];
  let st = '';
  pts.forEach((o) => {
    const [x, y] = pr(o.lng, o.lat);
    let side = o.label === 'links' ? -1 : o.label === 'rechts' ? 1 : (x > W * 0.62 ? -1 : 1);
    if (!o.label && placed.some((p) => Math.abs(p.y - y) < 18 * fs && p.side === side && Math.abs(p.x - x) < 160)) side = -side;
    placed.push({ x, y, side });
    const anchor = side > 0 ? 'start' : 'end';
    if (o.abstecher) {
      st += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${4.5 * fs}" fill="#fff" stroke="#0F4C45" stroke-width="2"/>`;
      st += `<text x="${(x + side * 10).toFixed(1)}" y="${(y + 4 * fs).toFixed(1)}" font-size="${12 * fs}" font-style="italic" text-anchor="${anchor}" fill="#3D4542" font-family="Fraunces, Georgia, serif" stroke="#F7F1E4" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">${esc(o.name)}</text>`;
      return;
    }
    st += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${9 * fs}" fill="#0F4C45" stroke="#fff" stroke-width="2"/>`;
    st += `<text x="${x.toFixed(1)}" y="${(y + 3.6 * fs).toFixed(1)}" font-size="${10 * fs}" font-weight="700" text-anchor="middle" fill="#fff" font-family="Inter, Helvetica, sans-serif">${o.nr}</text>`;
    st += `<text x="${(x + side * 15).toFixed(1)}" y="${(y + 5 * fs).toFixed(1)}" font-size="${15 * fs}" text-anchor="${anchor}" fill="#1F2422" font-family="Fraunces, Georgia, serif" stroke="#F7F1E4" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${esc(o.name)}</text>`;
  });
  g += `<g>${st}</g>`;
  // Kompassrose
  g += `<g transform="translate(${W - 40},${H - 46})" fill="none" stroke="#9C8C6C" stroke-width="1"><circle r="16"/><path d="M0 -24 L4 0 L0 24 L-4 0Z" fill="#9C8C6C"/><text y="-28" font-size="10" text-anchor="middle" fill="#9C8C6C" stroke="none" font-family="Inter, sans-serif">N</text></g>`;
  // Übersichts-Einsatz: ganzes Land mit Rahmen
  if (opts.inset !== false) {
    const iw = 96, ih = 150, ix = 14, iy = H - ih - 14;
    const ilon0 = 101.8, ilon1 = 110.2, ilat0 = 8.2, ilat1 = 23.6;
    const ik = Math.cos(16 * Math.PI / 180), is = Math.min(iw / ((ilon1 - ilon0) * ik), ih / (ilat1 - ilat0));
    const ip = ([a, b]) => [ix + (a - ilon0) * ik * is, iy + (ilat1 - b) * is];
    const bx0 = ip([lon0, lat1]), bx1 = ip([lon1, lat0]);
    g += `<g><rect x="${ix - 4}" y="${iy - 4}" width="${iw + 8}" height="${ih + 8}" rx="6" fill="#fff" fill-opacity=".8" stroke="#D8CDB6"/><path d="${smooth(VIETNAM.map(ip))}" fill="#E6DCC6" stroke="#B9A985" stroke-width=".6"/><rect x="${Math.max(ix, bx0[0]).toFixed(1)}" y="${Math.max(iy, bx0[1]).toFixed(1)}" width="${Math.max(4, Math.min(ix + iw, bx1[0]) - Math.max(ix, bx0[0])).toFixed(1)}" height="${Math.max(4, Math.min(iy + ih, bx1[1]) - Math.max(iy, bx0[1])).toFixed(1)}" fill="#B3262E" fill-opacity=".12" stroke="#B3262E" stroke-width="1.2"/></g>`;
  }
  return `<svg class="svgmap" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Übersichtskarte der Route"><defs><linearGradient id="${uid}-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4EEEA"/><stop offset="1" stop-color="#D6E6E0"/></linearGradient><filter id="${uid}-sh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#6E5E3C" flood-opacity=".18"/></filter></defs>${g}</svg>`;
}

export function legendHtml(v) {
  const used = [...new Set(v.route.map((r) => r.art))];
  if (!used.length) return '';
  return `<ul class="legend">${used.map((a) => `<li><span class="lg lg-${a}"></span>${esc(MODES[a]?.label || a)}</li>`).join('')}</ul>`;
}
