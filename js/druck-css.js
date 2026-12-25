// Gemeinsames Druck-CSS (A4-Magazin) für die Routen-PDFs (werkzeug/print.mjs)
// und das eigene Reisebuch aus dem Baukasten (site/js/bk-buch.js).
// Keine Abhängigkeiten, läuft im Browser und in Node.

// Schriften (Google Fonts)
export const FONT = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..600&family=Inter:wght@400;500;600&display=block';

// Tagesseiten, die knapp über eine Seite laufen, etwas verdichten (statt einer fast leeren Folgeseite)
export const FIT_CSS = `
@media screen { body { width: 178mm; margin: 0 auto; } }
.tag.d1 .tag-img { height: 64mm; margin-bottom: 6mm; } .tag.d1 .lead { font-size: 11.5pt; }
.tag.d2 .tag-img { height: 52mm; margin-bottom: 5mm; } .tag.d2 .lead { font-size: 11pt; } .tag.d2 .tl li { padding-bottom: 5pt; } .tag.d2 h2 { font-size: 21pt; }
.tag.d3 .tag-img { height: 44mm; margin-bottom: 4mm; } .tag.d3 .lead { font-size: 10.5pt; } .tag.d3 { font-size: 9pt; } .tag.d3 .tl li { padding-bottom: 4pt; } .tag.d3 h2 { font-size: 20pt; } .tag.d3 aside .box { font-size: 8.2pt; }
.blick.d1 .lead { font-size: 10.5pt; } .blick.d1 .hl li { font-size: 9pt; padding: 2pt 0 2pt 18pt; } .blick.d1 { font-size: 9pt; }
.blick.d2 .lead { font-size: 10pt; } .blick.d2 .hl li { font-size: 8.6pt; padding: 1.5pt 0 1.5pt 16pt; } .blick.d2 { font-size: 8.6pt; } .blick.d2 h2 { font-size: 20pt; }
.anhang.d1 .src { font-size: 7.2pt; } .anhang.d1 .src li { margin-bottom: 1pt; } .anhang.d1 { font-size: 8.4pt; }
.anhang.d2 .src { font-size: 6.8pt; } .anhang.d2 .src li { margin-bottom: 0; } .anhang.d2 { font-size: 8pt; }
`;
export const FIT_JS = `(function () {
  var P = 261 * 96 / 25.4 * 0.965;
  function fit() {
    document.querySelectorAll('section.tag, section.blick, section.anhang').forEach(function (s) {
      var n = s.classList.contains('tag') ? 3 : 2;
      var pages = Math.ceil(s.offsetHeight / P);
      if (pages < 2) return;
      var rest = s.offsetHeight - (pages - 1) * P;
      if (rest > P * 0.4) return;
      for (var l = 1; l <= n; l++) { s.classList.remove('d' + (l - 1)); s.classList.add('d' + l); if (Math.ceil(s.offsetHeight / P) < pages) return; }
      s.classList.remove('d' + n);
    });
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(fit);
})();`;

export const DRUCK_CSS = `
@page { size: A4; margin: 17mm 16mm 19mm; @bottom-center { content: counter(page); font: 500 8pt Inter, sans-serif; color: #8A8F8B; letter-spacing: .1em; } @top-right { content: 'Vietnam · Mai 2027'; font: italic 300 8pt Fraunces, serif; color: #A0A49F; } }
@page full { margin: 0; @bottom-center { content: none; } @top-right { content: none; } }
@page :first { margin: 0; @bottom-center { content: none; } @top-right { content: none; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 9.6pt/1.55 Inter, Helvetica, sans-serif; color: #1D2321; hyphens: auto; -webkit-hyphens: auto; }
a { color: #1C6B60; text-decoration: none; }
h1, h2, h3, h4 { font-family: Fraunces, Georgia, serif; font-weight: 400; margin: 0 0 .4em; line-height: 1.12; hyphens: manual; }
h2 { font-size: 26pt; font-weight: 330; color: #0F4C45; letter-spacing: -.01em; }
h3 { font-size: 12.5pt; font-weight: 450; }
h4 { font: 600 7pt Inter, sans-serif; letter-spacing: .18em; text-transform: uppercase; color: #B3262E; margin: 12pt 0 4pt; }
p { margin: 0 0 .7em; orphans: 3; widows: 3; }
.eb { font: 600 7pt Inter, sans-serif; letter-spacing: .22em; text-transform: uppercase; color: #B3262E; margin: 0 0 8pt; }
.eb.light { color: #F3D9DD; } .eb.c { text-align: center; }
.lead { font: 300 12.5pt/1.5 Fraunces, Georgia, serif; color: #3D4542; }
.small { font-size: 8pt; color: #6A716D; } .light { color: rgba(255,255,255,.7); } .mt { margin-top: 18pt; }
.ic { width: 1.1em; height: 1.1em; vertical-align: -.18em; }
section { break-before: page; }
section.cover { break-before: auto; }
.full { page: full; position: relative; width: 210mm; height: 296.6mm; overflow: hidden; }
img.bleed, .noimg.bleed { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.noimg { display: flex; align-items: center; justify-content: center; background: radial-gradient(120% 90% at 20% 10%, #1C6B60, #0F4C45 55%, #0B3833); color: rgba(255,255,255,.3); }
.noimg .ic { width: 40mm; height: 40mm; stroke-width: .6; }
.credit { position: absolute; right: 5mm; bottom: 3.5mm; font: 400 5.6pt Inter, sans-serif; color: rgba(255,255,255,.8); text-shadow: 0 0 2px rgba(0,0,0,.6); z-index: 3; }
.cover-shade { position: absolute; inset: 0; background: radial-gradient(ellipse 85% 42% at 30% 92%, rgba(8,28,25,.55) 0%, rgba(8,28,25,0) 75%), linear-gradient(180deg, rgba(8,28,25,.55) 0%, rgba(8,28,25,0) 22%, rgba(8,28,25,0) 40%, rgba(8,28,25,.55) 66%, rgba(8,28,25,.92) 100%); }
.cover-top { position: absolute; top: 18mm; left: 0; right: 0; text-align: center; color: #fff; font: 500 9pt Inter, sans-serif; letter-spacing: .5em; text-transform: uppercase; }
.cover-bottom { position: absolute; left: 20mm; right: 20mm; bottom: 24mm; color: #fff; }
.cover h1 { font-size: 44pt; font-weight: 300; line-height: 1.02; letter-spacing: -.015em; margin: 0 0 8pt; text-shadow: 0 1pt 14pt rgba(0,0,0,.35); }
.cover-sub { font: italic 300 17pt Fraunces, serif; color: #F6E8E1; margin: 0 0 18pt; }
.cover-for { display: inline-block; font: 600 7.5pt Inter, sans-serif; letter-spacing: .24em; text-transform: uppercase; border-top: 1px solid rgba(255,255,255,.5); padding-top: 8pt; color: rgba(255,255,255,.85); }
.widmung { text-align: center; padding: 48mm 18mm 0; }
.widmung h1 { font-size: 40pt; font-style: italic; font-weight: 300; color: #0F4C45; }
.seal { width: 16mm; height: 16mm; margin: 0 auto 8mm; border-radius: 50%; background: #B3262E; color: #fff; display: flex; align-items: center; justify-content: center; }
.seal .ic { width: 8mm; height: 8mm; }
.seal.big { width: 26mm; height: 26mm; } .seal.big .ic { width: 13mm; height: 13mm; }
.orn { color: #A8803A; margin: 6mm 0; } .orn .ic { width: 6mm; height: 6mm; }
.wtext { font: 300 13pt/1.7 Fraunces, serif; color: #3D4542; max-width: 125mm; margin: 0 auto; }
.gruss { font: italic 400 14pt Fraunces, serif; color: #B3262E; margin-top: 10mm; }
.blick .lead { font-size: 11.5pt; } .blick .hl li { padding: 3pt 0 3pt 20pt; font-size: 10pt; }
.blick-grid { display: grid; grid-template-columns: 1fr 80mm; gap: 9mm; }
.eck { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1px; background: #DDD0B8; border: 1px solid #DDD0B8; border-radius: 3mm; overflow: hidden; margin: 8pt 0 4pt; }
.eck div { background: #fff; padding: 7pt 9pt; } .eck b { display: block; font: 300 20pt/1 Fraunces, serif; color: #0F4C45; } .eck span { font-size: 7.5pt; color: #6A716D; }
.hl { margin: 0; padding: 0; list-style: none; counter-reset: h; }
.hl li { counter-increment: h; padding: 4pt 0 4pt 20pt; position: relative; border-bottom: 1px solid #EDE3D1; font: 400 10.5pt/1.35 Fraunces, serif; }
.hl li::before { content: counter(h, decimal-leading-zero); position: absolute; left: 0; top: 6pt; font: 600 6.5pt Inter, sans-serif; color: #B3262E; }
.hl li span { display: block; font: 400 8.5pt Inter, sans-serif; color: #6A716D; }
.mapcol .svgmap { width: 100%; border-radius: 3mm; border: 1px solid #DDD0B8; }
.legend { list-style: none; display: flex; flex-wrap: wrap; gap: 4pt 12pt; margin: 6pt 0; padding: 0; font-size: 7.5pt; color: #6A716D; }
.legend li { display: flex; align-items: center; gap: 5pt; } .lg { width: 18pt; border-top: 2.5pt solid #8A6A3F; } .lg-zug { border-top-color: #33475B; } .lg-flug { border-top: 2pt dotted #B3262E; } .lg-boot { border-top: 2pt dotted #2A6A8C; }
.stations { margin: 6pt 0 0; padding: 0 0 0 14pt; font-size: 8.5pt; } .stations li { padding: 1.5pt 0; } .stations span { color: #6A716D; margin-left: 6pt; }
.jade { background: #0F4C45; color: #EAF2EF; border-radius: 4mm; padding: 9mm 10mm; margin: 4mm 0 8mm; break-inside: avoid; }
.jade h3 { color: #fff; font-size: 17pt; } .jade p { color: rgba(255,255,255,.88); }
.flight div { display: grid; grid-template-columns: 22mm 1fr; padding: 3pt 0; } .flight span { font: 600 6.5pt Inter, sans-serif; letter-spacing: .18em; text-transform: uppercase; color: rgba(255,255,255,.6); padding-top: 3pt; } .flight b { font: 400 11pt Fraunces, serif; color: #fff; }
.termin { border-top: 1px solid rgba(255,255,255,.2); padding-top: 6pt; margin-top: 8pt; font-size: 8.5pt; }
.fl { list-style: none; padding: 0; margin: 0 0 .6em; } .fl li { position: relative; padding-left: 11pt; margin-bottom: 3pt; } .fl li::before { content: ''; position: absolute; left: 0; top: 5pt; width: 4pt; height: 4pt; border-radius: 50%; background: #B3262E; }
.jade .fl li::before { background: #E9A7B4; }
.cols2 { column-count: 2; column-gap: 9mm; } .cols2 h3 { break-after: avoid; } .kap { break-inside: avoid-column; margin-bottom: 8mm; } .kap .sub { break-inside: avoid; }
.ort-img { position: absolute; left: 0; right: 0; top: 0; height: 168mm; }
.ort-text { position: absolute; left: 0; right: 0; bottom: 0; top: 168mm; padding: 11mm 18mm 14mm; background: #F7F2E8; }
.ort-text h2 { font-size: 36pt; margin-bottom: 5mm; }
.ort-cols { column-count: 2; column-gap: 9mm; font-size: 9.6pt; }
.ort-cols p:first-child { font: 300 11.5pt/1.5 Fraunces, serif; color: #3D4542; }
.wohnen { font-size: 8.5pt; color: #3D4542; border-top: 1px solid #DDD0B8; padding-top: 5pt; }
.tag-img { position: relative; height: 82mm; border-radius: 3mm; overflow: hidden; margin-bottom: 8mm; }
.tag-img img, .tag-img .noimg { width: 100%; height: 100%; object-fit: cover; }
.tag-img::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10,28,25,0) 40%, rgba(10,28,25,.72)); }
.tag-num { position: absolute; z-index: 2; left: 7mm; bottom: 5mm; color: #fff; font: 300 34pt/0.9 Fraunces, serif; }
.tag-num small { display: block; font: 600 6.5pt Inter, sans-serif; letter-spacing: .22em; text-transform: uppercase; margin-bottom: 3pt; }
.tag-num.plain { position: static; color: #0F4C45; margin-bottom: 4mm; }
.tag h2 { font-size: 24pt; }
.tag-grid { display: grid; grid-template-columns: 1fr 58mm; gap: 8mm; margin-top: 4mm; } .tag-grid.one { grid-template-columns: 1fr; }
.tl { list-style: none; margin: 0; padding: 0; }
.tl li { display: grid; grid-template-columns: 17mm 1fr; gap: 3mm; padding: 0 0 7pt; break-inside: avoid; }
.tl .z { font: 600 6.8pt/1.9 Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #1C6B60; border-top: 1.5pt solid #1C6B60; padding-top: 2pt; }
.tl h3 { margin: 1pt 0 3pt; } .tl p { margin-bottom: 4pt; color: #3D4542; }
.tipp { background: #F6E1E4; padding: 4pt 7pt; border-radius: 2mm; color: #5B2B33; font-size: 8.8pt; }
.pl { font-size: 8pt; } .dir { margin-top: 8pt; font-weight: 600; font-size: 9pt; }
.alt { border-left: 2pt solid #E9A7B4; padding: 2pt 0 2pt 8pt; margin-top: 8pt; break-inside: avoid; } .alt h4 { margin-top: 0; }
aside .box { background: #F7F2E8; border-radius: 3mm; padding: 6pt 9pt 4pt; margin-bottom: 4mm; break-inside: avoid; font-size: 8.6pt; }
.box { background: #F7F2E8; border-radius: 3mm; padding: 6pt 9pt 4pt; margin-bottom: 4mm; break-inside: avoid; font-size: 8.6pt; }
.box h4 { margin-top: 2pt; } .note { background: #DCEAE5; } .gz { margin-top: 8pt; }
.mv { border-bottom: 1px dashed #DDD0B8; padding-bottom: 4pt; margin-bottom: 5pt; } .mv:last-child { border: 0; }
.mvh { font: 600 6.8pt Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; margin-bottom: 2pt; } .mvt { margin-bottom: 2pt; font-family: Fraunces, serif; font-size: 10pt; }
.links { font-size: 8pt; }
.vl { list-style: none; margin: 4mm 0; padding: 0; } .vl li { display: grid; grid-template-columns: 10mm 9mm 1fr; padding: 4.5pt 0; border-bottom: 1px solid #EDE3D1; font: 400 11pt/1.3 Fraunces, serif; break-inside: avoid; } .vl li b { font-weight: 300; color: #0F4C45; font-size: 14pt; } .vl .wd { font: 600 7pt/2.2 Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #6A716D; } .vl li.vo { display: block; border: 0; padding: 10pt 0 2pt; font: 600 7pt Inter, sans-serif; letter-spacing: .2em; text-transform: uppercase; color: #B3262E; } .vl li.vo span { color: #6A716D; margin-left: 6pt; }
.checks { list-style: none; padding: 0; margin: 0; } .checks li { display: grid; grid-template-columns: 8mm 1fr; padding: 6pt 0; border-bottom: 1px solid #EDE3D1; break-inside: avoid; }
.box2 { width: 4mm; height: 4mm; border: 1.2pt solid #1C6B60; border-radius: 1mm; margin-top: 2pt; } .checks b { font: 450 11pt Fraunces, serif; } .checks span { color: #6A716D; font-size: 8.5pt; }
.sec { margin-top: 10mm; font-size: 16pt; color: #0F4C45; } .ns { border-left: 2pt solid #E9A7B4; padding-left: 8pt; margin-bottom: 6pt; break-inside: avoid; }
.wissen .kap h3 { font-size: 14pt; color: #0F4C45; }
.fine-list { list-style: none; padding: 0; margin: 0 0 .6em; } .fine-list li { position: relative; padding-left: 11pt; margin-bottom: 3pt; } .fine-list li::before { content: ''; position: absolute; left: 0; top: 5pt; width: 4pt; height: 4pt; border-radius: 50%; background: #B3262E; }
.lbtn { color: #1C6B60; margin-right: 8pt; } .lbtn .ic { display: none; } .linkrow { font-size: 8.5pt; } .k { font-weight: 600; }
.src { padding-left: 14pt; font-size: 7.8pt; column-count: 2; column-gap: 8mm; } .src li { margin-bottom: 2pt; break-inside: avoid; } .src a { word-break: break-all; hyphens: none; }
.back { background: #0F4C45; color: #fff; display: flex; align-items: center; justify-content: center; text-align: center; }
.back::before { content: ''; position: absolute; inset: 14mm; border: 1px solid rgba(255,255,255,.18); }
.back-in { position: absolute; top: 105mm; left: 0; right: 0; }
.viet { font: italic 300 22pt Fraunces, serif; margin: 8mm 0 2mm; color: #F6E8E1; } .gute { font: 600 8pt Inter, sans-serif; letter-spacing: .3em; text-transform: uppercase; color: #E9A7B4; }
`;
