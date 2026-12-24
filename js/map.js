// Interaktive Karten mit Leaflet (von unpkg, mit SRI). Fällt auf die SVG-Karte zurück.
import { esc, CATS, MODES, icon, gmapsSearch } from './shared.js?v=d156feb4';
import { svgMap } from './geo.js?v=d156feb4';

const maps = new Set();
export function destroyMaps() { for (const m of maps) { try { m.remove(); } catch { /* */ } } maps.clear(); }

function baseLayers(L) {
  const voyager = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18, className: 'tiles-topo',
    attribution: '&copy; <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>, HERE, Garmin, USGS, OpenStreetMap',
  });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18, attribution: '&copy; Esri, Maxar, Earthstar Geographics',
  });
  return { voyager, sat };
}

function arc(a, b, n = 40) {
  const [y1, x1] = a, [y2, x2] = b;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
  const cx = mx + dy * 0.22, cy = my - dx * 0.22;
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([(1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2, (1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2]); }
  return pts;
}

function addRoute(L, map, v) {
  const g = L.layerGroup().addTo(map);
  for (const s of v.route) {
    const a = [s.von.lat, s.von.lng], b = [s.nach.lat, s.nach.lng];
    const m = MODES[s.art] || MODES.auto;
    const tip = `${m.label}: ${esc(s.von.name)} → ${esc(s.nach.name)}`;
    if (s.art === 'flug') L.polyline(arc(a, b), { color: m.color, weight: 3, dashArray: '2 8', lineCap: 'round', opacity: .95 }).bindTooltip(tip, { sticky: true }).addTo(g);
    else if (s.art === 'zug') { L.polyline([a, b], { color: m.color, weight: 6, opacity: .95 }).bindTooltip(tip, { sticky: true }).addTo(g); L.polyline([a, b], { color: '#fff', weight: 2, dashArray: '6 6', interactive: false }).addTo(g); }
    else if (s.art === 'boot') L.polyline([a, b], { color: m.color, weight: 3.5, dashArray: '1 7', lineCap: 'round' }).bindTooltip(tip, { sticky: true }).addTo(g);
    else L.polyline([a, b], { color: m.color, weight: 4, opacity: .9 }).bindTooltip(tip, { sticky: true }).addTo(g);
  }
  return g;
}

export function popupHtml(h, v, D) {
  const c = CATS[h.kategorie] || CATS.stadt;
  const f = h.foto && D.foto(h.foto);
  const ort = v.ortById[h.ort];
  return `<div class="pop">${f ? `<div class="ph" style="background-image:url(${f.lqip || ''})"><img src="${f.src}-800.jpg" alt="${esc(f.caption || h.name)}" class="ok"></div>` : ''}<div class="pop-in"><p class="eyebrow" style="color:${c.color}">${esc(c.label)}${ort ? ` · ${esc(ort.name)}` : ''}</p><h4>${esc(h.name)}</h4>${h.text ? `<p>${esc(h.text)}</p>` : ''}<a class="btn btn-s" href="${esc(gmapsSearch(h))}" target="_blank" rel="noopener">${icon('pin')}In Google Maps öffnen</a>${h.tag != null && v.tage.some((t) => t.nr === h.tag) ? `<a class="tl" href="#/r/${v.id}/tag-${h.tag}">Tag ${h.tag}</a>` : ''}</div></div>`;
}

const hsIcon = (L, h) => { const c = CATS[h.kategorie] || CATS.stadt; return L.divIcon({ className: '', html: `<div class="mk" style="--c:${c.color}">${icon(c.icon)}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] }); };

export function mountRouteMap(el, v, D, filterEl) {
  const L = window.L;
  if (!L) { el.innerHTML = svgMap(v, { aspect: 0.9 }); el.classList.add('is-svg'); return null; }
  const map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: true, tap: true });
  maps.add(map);
  const { voyager, sat } = baseLayers(L);
  voyager.addTo(map);
  L.control.layers({ 'Karte': voyager, 'Satellit': sat }, null, { position: 'bottomleft' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  addRoute(L, map, v);
  const bounds = [];
  const groups = {};
  for (const h of v.hotspots) {
    if (h.lat == null || h.lng == null) continue;
    const g = groups[h.kategorie] || (groups[h.kategorie] = L.layerGroup().addTo(map));
    L.marker([h.lat, h.lng], { icon: hsIcon(L, h), title: h.name, riseOnHover: true, keyboard: true }).bindPopup(() => popupHtml(h, v, D), { maxWidth: 280, minWidth: 260, autoPanPadding: [30, 60] }).addTo(g);
    bounds.push([h.lat, h.lng]);
  }
  const lngs = v.orte.filter((o) => o.lng != null).map((o) => o.lng);
  const lmax = Math.max(...lngs), lmin = Math.min(...lngs);
  v.orte.forEach((o) => {
    if (o.lat == null || o.lng == null) return;
    const left = lmax - lmin > 0.5 && o.lng > lmax - (lmax - lmin) * 0.22;
    const ic = o.abstecher ? L.divIcon({ className: '', html: '<div class="mk-ab"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) : L.divIcon({ className: '', html: `<div class="mk-ort">${o.nr}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    L.marker([o.lat, o.lng], { icon: ic, zIndexOffset: o.abstecher ? 500 : 1000, title: o.name, keyboard: false })
      .bindTooltip(esc(o.name), { permanent: true, direction: left ? 'left' : 'right', offset: [(o.abstecher ? 8 : 14) * (left ? -1 : 1), 0], className: `${o.abstecher ? 'ort-label ab' : 'ort-label'}${left ? ' l' : ''}` }).addTo(map);
    bounds.push([o.lat, o.lng]);
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [40, 40] }); else map.setView([16, 106.5], 5);
  const zl = () => el.classList.toggle('z-low', map.getZoom() < 8.5);
  map.on('zoomend', zl); zl();
  // Filter
  if (filterEl) {
    const cats = Object.keys(groups);
    filterEl.innerHTML = cats.length > 1 ? cats.map((k) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="true"><span class="dot" style="--c:${CATS[k].color}">${icon(CATS[k].icon)}</span>${esc(CATS[k].label)}</button>`).join('') : '';
    filterEl.onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      if (on) groups[b.dataset.cat].addTo(map); else map.removeLayer(groups[b.dataset.cat]);
    };
  }
  return map;
}

// Tageskarte: Programmpunkte nummeriert, dazu Hotspots des Tages
export function mountDayMap(el, pts, extra, v, D) {
  const L = window.L;
  if (!L) { el.remove(); return null; }
  const map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: true });
  maps.add(map);
  const { voyager, sat } = baseLayers(L);
  voyager.addTo(map);
  L.control.layers({ 'Karte': voyager, 'Satellit': sat }, null, { position: 'bottomleft' }).addTo(map);
  map.attributionControl.setPrefix(false);
  const b = [];
  if (pts.length > 1) L.polyline(pts.map((p) => [p.lat, p.lng]), { color: '#0F4C45', weight: 2.5, dashArray: '4 6', opacity: .7 }).addTo(map);
  pts.forEach((p, i) => {
    L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: `<div class="mk-num">${i + 1}</div>`, iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] }), title: p.label })
      .bindPopup(`<div class="pop"><div class="pop-in"><h4>${esc(p.label)}</h4>${p.sub ? `<p>${esc(p.sub)}</p>` : ''}<a class="btn btn-s" href="${esc(gmapsSearch(p))}" target="_blank" rel="noopener">${icon('pin')}In Google Maps öffnen</a></div></div>`, { maxWidth: 280, minWidth: 240 }).addTo(map);
    b.push([p.lat, p.lng]);
  });
  for (const h of extra) {
    L.marker([h.lat, h.lng], { icon: hsIcon(L, h), title: h.name }).bindPopup(() => popupHtml(h, v, D), { maxWidth: 280, minWidth: 260 }).addTo(map);
    b.push([h.lat, h.lng]);
  }
  if (b.length === 1) map.setView(b[0], 14); else map.fitBounds(b, { padding: [34, 34], maxZoom: 15 });
  return map;
}
