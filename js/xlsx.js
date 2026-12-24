// Minimaler XLSX-Schreiber (Office Open XML) ohne Abhängigkeiten.
// Läuft in Node und im Browser. ZIP ohne Kompression (Methode „stored“),
// das lesen Excel, Numbers, LibreOffice und Google Tabellen problemlos.

const enc = new TextEncoder();
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export function zip(files) { // files: [{name, data:Uint8Array|string}]
  const parts = [], central = [];
  let off = 0;
  const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (12 << 5) | 24;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
export const colName = (i) => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export const dateSerial = (d) => Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(1899, 11, 30)) / 86400000);

// Feste Stil-Tabelle (Index = s-Attribut)
const JADE = 'FF0F4C45', SAND = 'FFF4EDE0', SAND2 = 'FFEADFCB', LACK = 'FFB3262E', INK = 'FF1F2422', GREY = 'FF6B6F6C';
const FONTS = [
  `<font><sz val="11"/><color rgb="${INK}"/><name val="Calibri"/><family val="2"/></font>`, // 0
  `<font><b/><sz val="20"/><color rgb="${JADE}"/><name val="Georgia"/><family val="1"/></font>`, // 1 Titel
  `<font><i/><sz val="11"/><color rgb="${GREY}"/><name val="Calibri"/><family val="2"/></font>`, // 2 Untertitel
  `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>`, // 3 Kopf
  `<font><b/><sz val="11"/><color rgb="${INK}"/><name val="Calibri"/><family val="2"/></font>`, // 4 fett
  `<font><u/><sz val="11"/><color rgb="FF1F5F99"/><name val="Calibri"/><family val="2"/></font>`, // 5 Link
  `<font><b/><sz val="13"/><color rgb="${LACK}"/><name val="Calibri"/><family val="2"/></font>`, // 6 Eingabe
  `<font><b/><sz val="12"/><color rgb="${JADE}"/><name val="Georgia"/><family val="1"/></font>`, // 7 Abschnitt
];
const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
  `<fill><patternFill patternType="solid"><fgColor rgb="${JADE}"/><bgColor indexed="64"/></patternFill></fill>`, // 2
  `<fill><patternFill patternType="solid"><fgColor rgb="${SAND}"/><bgColor indexed="64"/></patternFill></fill>`, // 3
  `<fill><patternFill patternType="solid"><fgColor rgb="FFFFF3C4"/><bgColor indexed="64"/></patternFill></fill>`, // 4 Eingabe
  `<fill><patternFill patternType="solid"><fgColor rgb="${SAND2}"/><bgColor indexed="64"/></patternFill></fill>`, // 5
];
const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>',
  '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD9CFBC"/></bottom><diagonal/></border>', // 1
  `<border><left style="medium"><color rgb="${LACK}"/></left><right style="medium"><color rgb="${LACK}"/></right><top style="medium"><color rgb="${LACK}"/></top><bottom style="medium"><color rgb="${LACK}"/></bottom><diagonal/></border>`, // 2
];
// numFmt 164: Datum mit dt. Wochentag, 165: Wochentag lang, 166: Datum kurz
const NUMFMTS = '<numFmts count="3"><numFmt numFmtId="164" formatCode="[$-407]ddd, dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="[$-407]dddd"/><numFmt numFmtId="166" formatCode="dd.mm.yyyy"/></numFmts>';
const xf = (numFmt, font, fill, border, align = '') => `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${numFmt ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}${align ? ` applyAlignment="1"><alignment ${align}/></xf>` : '/>'}`;
const TOPWRAP = 'vertical="top" wrapText="1"';
export const ST = {};
const XFS = [];
function def(name, s) { ST[name] = XFS.length; XFS.push(s); }
def('default', xf(0, 0, 0, 0));
def('title', xf(0, 1, 0, 0, 'vertical="center"'));
def('subtitle', xf(0, 2, 0, 0, 'vertical="center" wrapText="1"'));
def('header', xf(0, 3, 2, 0, 'vertical="center" wrapText="1"'));
def('text', xf(0, 0, 0, 1, TOPWRAP));
def('bold', xf(0, 4, 0, 1, TOPWRAP));
def('date', xf(164, 4, 0, 1, 'vertical="top"'));
def('weekday', xf(165, 0, 0, 1, 'vertical="top"'));
def('link', xf(0, 5, 0, 1, TOPWRAP));
def('input', xf(164, 6, 4, 2, 'horizontal="center" vertical="center"'));
def('label', xf(0, 4, 0, 0, 'vertical="center"'));
def('section', xf(0, 7, 0, 0, 'vertical="bottom"'));
def('band', xf(0, 4, 3, 1, TOPWRAP));
def('bandDate', xf(164, 4, 3, 1, 'vertical="top"'));
def('bandWeekday', xf(165, 4, 3, 1, 'vertical="top"'));
def('center', xf(0, 4, 0, 1, 'horizontal="center" vertical="top"'));
def('muted', xf(0, 2, 0, 0, TOPWRAP));
def('num', xf(0, 0, 0, 1, 'horizontal="center" vertical="top"'));

const stylesXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${NUMFMTS}<fonts count="${FONTS.length}">${FONTS.join('')}</fonts><fills count="${FILLS.length}">${FILLS.join('')}</fills><borders count="${BORDERS.length}">${BORDERS.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${XFS.length}">${XFS.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

// Zelle: string | number | null | {v, f, s, t:'d'|'n'|'s'|'b', link:{url,label}}
function cellXml(c, ref) {
  if (c == null || c === '') return '';
  if (typeof c === 'string') return `<c r="${ref}" s="${ST.text}" t="inlineStr"><is><t xml:space="preserve">${x(c)}</t></is></c>`;
  if (typeof c === 'number') return `<c r="${ref}" s="${ST.num}"><v>${c}</v></c>`;
  const s = ST[c.s] ?? ST.text;
  if (c.link) {
    const u = String(c.link.url).replace(/"/g, '""'), l = String(c.link.label || c.link.url).replace(/"/g, '""');
    return `<c r="${ref}" s="${ST[c.s] ?? ST.link}" t="str"><f>${x(`HYPERLINK("${u}","${l}")`)}</f><v>${x(c.link.label || c.link.url)}</v></c>`;
  }
  if (c.f) {
    const isNum = typeof c.v === 'number';
    return `<c r="${ref}" s="${s}"${isNum ? '' : ' t="str"'}><f>${x(c.f)}</f>${c.v != null ? `<v>${x(c.v)}</v>` : ''}</c>`;
  }
  if (c.v instanceof Date) return `<c r="${ref}" s="${s}"><v>${dateSerial(c.v)}</v></c>`;
  if (typeof c.v === 'number') return `<c r="${ref}" s="${s}"><v>${c.v}</v></c>`;
  if (c.v == null || c.v === '') return `<c r="${ref}" s="${s}"/>`;
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
}
function sheetXml(sh) {
  const rows = sh.rows || [];
  const cols = (sh.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const pane = sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sh.freeze + 1}" sqref="A${sh.freeze + 1}"/>` : '';
  const data = rows.map((r, ri) => {
    if (!r) return '';
    const cells = Array.isArray(r) ? r : r.cells;
    const ht = !Array.isArray(r) && r.h ? ` ht="${r.h}" customHeight="1"` : '';
    return `<row r="${ri + 1}"${ht}>${cells.map((c, ci) => cellXml(c, colName(ci) + (ri + 1))).join('')}</row>`;
  }).join('');
  const merges = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  const af = sh.autofilter ? `<autoFilter ref="${sh.autofilter}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${sh.tabSelected ? ' tabSelected="1"' : ''} zoomScale="110">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData>${af}${merges}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
export function writeXlsx({ sheets, title = '' }) {
  const names = sheets.map((s, i) => String(s.name || `Blatt${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:language>de-DE</dc:language></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Reiseplan</Application></Properties>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: stylesXml() },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml({ ...s, tabSelected: i === 0 }) })),
  ];
  return zip(files);
}
