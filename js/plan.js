// „Mein Plan“: bearbeitbare Kopie einer Variante, gespeichert im Browser (localStorage).
import { esc, icon, planTage, fmtDate, fmtDateLong, addDays, isoDate, gmapsSearch } from './shared.js?v=d156feb4';
import { planWorkbook } from './excel.js?v=d156feb4';

const KEY = (id) => `vn27.plan.${id}`;
let uid = 0;
const nid = () => `i${Date.now().toString(36)}${(uid++).toString(36)}`;

export function loadPlan(id) { try { return JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch { return null; } }
export function savePlan(p) { p.geaendert = new Date().toISOString(); try { localStorage.setItem(KEY(p.v), JSON.stringify(p)); return true; } catch { return false; } }
export function listPlans(ids) { return ids.map(loadPlan).filter(Boolean); }

export function newPlan(v) {
  return {
    format: 'vn27-plan', version: 1, v: v.id, titel: v.titel, start: isoDate(v.start), erstellt: new Date().toISOString(),
    tage: planTage(v).map((r) => ({
      nr: r.nr, ort: r.ortName, titel: r.titel || (r.ortName ? `Freier Tag in ${r.ortName}` : ''), notiz: '',
      items: (r.tag?.programm || []).map((p) => ({ id: nid(), zeit: p.zeit, titel: p.titel, text: p.text, ort: p.ort || null, done: false })),
    })),
    buchen: v.vorab_buchen.map((b) => ({ id: nid(), was: b.was, wann: b.wann, wo: b.wo, url: b.url, done: false })),
  };
}

function toast(msg, undo) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  document.body.append(t);
  if (undo) t.querySelector('button').onclick = () => { undo(); t.remove(); };
  setTimeout(() => t.remove(), 5000);
}

function saveBlob(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function renderPlan(host, v, D) {
  const root = document.createElement('div');
  host.replaceChildren(root);
  let p = loadPlan(v.id);
  if (!p) {
    root.innerHTML = `<header class="plan-head"><div class="wrap"><p class="eyebrow">Mein Plan · Variante ${esc(v.buchstabe)}</p><h1>${esc(v.titel)}</h1><p>Übernehmt diese Route als eigenen Plan. Dann könnt ihr ein Startdatum wählen, Programmpunkte abhaken, streichen oder eigene ergänzen und Notizen schreiben. Alles bleibt auf diesem Gerät gespeichert, und als Excel nehmt ihr es mit an den PC.</p></div></header>
      <section class="section"><div class="wrap narrow plan-empty"><div class="ornament">${icon('plan')}</div><p class="lead">Der Plan ist eine Kopie: Die Reise hier auf der Seite bleibt, wie sie ist.</p><div class="btns" style="justify-content:center"><button class="btn" id="take">${icon('plan')}Plan übernehmen</button><a class="btn btn-ghost" href="#/v/${v.id}">Zur Variante</a></div></div></section>`;
    root.querySelector('#take').onclick = () => { p = newPlan(v); savePlan(p); renderPlan(host, v, D); toast('Plan übernommen und gespeichert'); };
    return;
  }
  const start = new Date(p.start + 'T00:00:00Z');
  const last = p.tage.length - 1;
  root.innerHTML = `<header class="plan-head"><div class="wrap"><p class="eyebrow">Mein Plan · Variante ${esc(v.buchstabe)}</p><h1>${esc(p.titel || v.titel)}</h1>
    <div class="plan-start"><label>Abflug (Tag 0)<input type="date" id="start" value="${esc(p.start)}" min="2026-12-01" max="2029-12-31"></label><span class="range">${esc(fmtDateLong(start))} bis ${esc(fmtDateLong(addDays(start, last)))}</span></div></div></header>
    <div class="plan-tools"><div class="wrap">
      <button class="btn btn-s" data-act="xlsx">${icon('download')}Excel</button>
      <button class="btn btn-s btn-ghost" data-act="print">${icon('druck')}Drucken</button>
      <button class="btn btn-s btn-ghost" data-act="json">${icon('download')}Sicherung</button>
      <button class="btn btn-s btn-ghost" data-act="import">${icon('hochladen')}Sicherung laden</button>
      <button class="btn btn-s btn-ghost" data-act="reset">Neu beginnen</button>
      <input type="file" id="imp" accept="application/json,.json" hidden>
    </div></div>
    <section class="section" style="padding-top:28px"><div class="wrap narrow">
      ${p.tage.map((t, i) => {
        const d = addDays(start, t.nr);
        return `<details class="pday" data-nr="${t.nr}"${i === 1 ? ' open' : ''}><summary><span class="d">${t.nr}<small>${esc(fmtDate(d).slice(0, 2))} ${esc(fmtDate(d).slice(4, 9))}</small></span><span class="t"><small>${esc(t.ort || (t.nr === 0 ? 'Deutschland' : ''))}</small>${esc(t.titel || '')}</span>${icon('pfeil', 'ic chev')}</summary>
        <div class="pbody">
          <ul class="pitems">${(t.items || []).map((it) => `<li class="pitem${it.done ? ' done' : ''}" data-id="${esc(it.id)}"><input type="checkbox" aria-label="${esc(it.titel)} abhaken"${it.done ? ' checked' : ''}><div class="pt">${it.zeit ? `<small>${esc(it.zeit)}</small>` : ''}<b>${esc(it.titel)}</b>${it.eigen ? '<span class="eigen">eigen</span>' : ''}${it.ort && (it.ort.gmaps || it.ort.lat != null) ? `<small><a href="${esc(gmapsSearch(it.ort))}" target="_blank" rel="noopener" class="noprint">${esc(it.ort.name || 'Karte')} in Google Maps</a></small>` : ''}</div><button class="icon-btn" data-del aria-label="${esc(it.titel)} entfernen">${icon('muell')}</button></li>`).join('') || '<li class="muted" style="padding:8px 0">Noch nichts geplant.</li>'}</ul>
          <form class="padd"><input name="zeit" placeholder="Zeit" aria-label="Zeit"><input name="titel" placeholder="Eigener Programmpunkt" aria-label="Eigener Programmpunkt" required><button class="btn btn-s" aria-label="Hinzufügen">${icon('plus')}</button></form>
          <label class="plabel" for="n${t.nr}">Notizen</label><textarea class="pnote" id="n${t.nr}" placeholder="Unterkunft, Ideen, Reservierungen …">${esc(t.notiz || '')}</textarea>
        </div></details>`;
      }).join('')}
      <div class="blk"><h2>Vorab buchen</h2><ul class="pitems" id="buchen">${p.buchen.map((b) => `<li class="pitem${b.done ? ' done' : ''}" data-bid="${esc(b.id)}"><input type="checkbox" aria-label="${esc(b.was)} erledigt"${b.done ? ' checked' : ''}><div class="pt"><b>${esc(b.was)}</b><small>${esc([b.wann, b.wo].filter(Boolean).join(' · '))}${b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener">Link</a>` : ''}</small></div><button class="icon-btn" data-bdel aria-label="${esc(b.was)} entfernen">${icon('muell')}</button></li>`).join('')}</ul>
      <form class="padd" id="badd" style="grid-template-columns:1fr auto"><input name="was" placeholder="Weitere Buchung, z. B. Unterkunft in Huế" aria-label="Weitere Buchung" required><button class="btn btn-s" aria-label="Hinzufügen">${icon('plus')}</button></form></div>
      <p class="muted" style="margin-top:30px;font-size:.88rem">Gespeichert auf diesem Gerät im Browser. Für ein anderes Gerät: „Sicherung“ herunterladen und dort mit „Sicherung laden“ öffnen. Die Excel-Datei rechnet alle Daten aus dem Startdatum, das ihr dort ändern könnt.</p>
    </div></section>`;

  const save = () => { if (!savePlan(p)) toast('Speichern nicht möglich (privater Modus?)'); };
  const dayOf = (el) => p.tage.find((t) => String(t.nr) === el.closest('.pday').dataset.nr);
  root.querySelector('#start').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { p.start = e.target.value; save(); renderPlan(host, v, D); toast(`Abflug am ${fmtDate(new Date(p.start + 'T00:00:00Z'))}`); } };
  root.addEventListener('change', (e) => {
    const li = e.target.closest('.pitem');
    if (e.target.type === 'checkbox' && li) {
      if (li.dataset.bid) { const b = p.buchen.find((x) => x.id === li.dataset.bid); b.done = e.target.checked; }
      else { const it = dayOf(li).items.find((x) => x.id === li.dataset.id); it.done = e.target.checked; }
      li.classList.toggle('done', e.target.checked); save();
    }
  });
  let timer;
  root.addEventListener('input', (e) => { if (e.target.classList.contains('pnote')) { dayOf(e.target).notiz = e.target.value; clearTimeout(timer); timer = setTimeout(save, 400); } });
  root.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]'), bdel = e.target.closest('[data-bdel]');
    if (del) {
      const t = dayOf(del), id = del.closest('.pitem').dataset.id, idx = t.items.findIndex((x) => x.id === id), [it] = t.items.splice(idx, 1);
      save(); renderPlan(host, v, D); openDay(host, t.nr);
      toast(`„${it.titel}“ entfernt`, () => { t.items.splice(idx, 0, it); save(); renderPlan(host, v, D); openDay(host, t.nr); });
    }
    if (bdel) {
      const id = bdel.closest('.pitem').dataset.bid, idx = p.buchen.findIndex((x) => x.id === id), [b] = p.buchen.splice(idx, 1);
      save(); renderPlan(host, v, D);
      toast(`„${b.was}“ entfernt`, () => { p.buchen.splice(idx, 0, b); save(); renderPlan(host, v, D); });
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'xlsx') { saveBlob(planWorkbook(v, p), `Mein-Plan_Vietnam-2027_Variante-${v.buchstabe}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast('Excel-Datei wird gespeichert'); }
    if (act === 'json') saveBlob(new TextEncoder().encode(JSON.stringify(p, null, 1)), `Mein-Plan_Vietnam-2027_Variante-${v.buchstabe}_Sicherung.json`, 'application/json');
    if (act === 'import') root.querySelector('#imp').click();
    if (act === 'print') { root.querySelectorAll('details.pday').forEach((d) => { d.open = true; }); setTimeout(() => window.print(), 60); }
    if (act === 'reset' && confirm('Den Plan verwerfen und neu aus der Variante beginnen? Eure Notizen und Änderungen gehen dabei verloren.')) { const old = p; p = newPlan(v); p.start = old.start; save(); renderPlan(host, v, D); toast('Plan neu begonnen', () => { p = old; save(); renderPlan(host, v, D); }); }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'badd') { const was = f.was.value.trim(); if (!was) return; p.buchen.push({ id: nid(), was, wann: '', wo: '', url: '', done: false }); save(); renderPlan(host, v, D); return; }
    const titel = f.titel.value.trim(); if (!titel) return;
    const t = dayOf(f);
    t.items.push({ id: nid(), zeit: f.zeit.value.trim(), titel, text: '', ort: null, done: false, eigen: true });
    save(); renderPlan(host, v, D); openDay(host, t.nr);
  });
  root.querySelector('#imp').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (j.format !== 'vn27-plan' || !Array.isArray(j.tage)) throw new Error('format');
      if (j.v !== v.id && !confirm(`Diese Sicherung gehört zu Variante ${String(j.v).toUpperCase()}. Trotzdem dort speichern?`)) return;
      localStorage.setItem(KEY(j.v), JSON.stringify(j));
      location.hash = `#/plan/${j.v}`; renderPlan(host, D.v[j.v] || v, D); toast('Sicherung geladen');
    } catch { toast('Diese Datei ist keine Plan-Sicherung.'); }
  };
}
function openDay(host, nr) { const d = host.querySelector(`.pday[data-nr="${nr}"]`); if (d) { d.open = true; } }
export function onBeforePrint() { document.querySelectorAll('details').forEach((d) => { d.open = true; }); }
