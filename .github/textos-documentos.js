/* Los documentos que Epi arma (PDF completo, reporte de Airbnb, contrato de adelanto, comprobante impreso y en imagen) muestran
   cada texto tal como se escribió, y una dirección se abre o se guarda solo si es https o un archivo que Epi mismo arma. Corre las funciones de
   app.jsx y de apps-script/enlaces.js de verdad, con una ventana de mentira y sin red.
   node .github/textos-documentos.js [carpeta de Epi] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const EPI = process.argv[2] || path.join(__dirname, '..'), lee = f => fs.readFileSync(path.join(EPI, f), 'utf8');
let fallo = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fallo = 1; console.log('::error::' + m); } else console.log('✓ ' + m); };
const app = lee('app.jsx'), index = lee('index.html');

/* ── 1 · Cómo está escrito ── */
const cuenta = (t, rx) => (t.match(rx) || []).length;
ok(cuenta(app, /document\.write\(/g) === 1 && cuenta(app, /window\.open\(\s*["']{2}/g) === 1, 'una sola función abre y escribe un documento → usa epiVentana({titulo, estilos, cuerpo}, medidas)');
ok(cuenta(app, /new EpiMarcado\(/g) === 1, 'solo epiH arma un trozo de documento → escribe epiH`…${texto}…`');
ok(!/insertAdjacentHTML|outerHTML\s*=|dangerouslySetInnerHTML|srcDoc|createContextualFragment/i.test(app + index), 'nadie mete HTML en la página por otro camino → usa React o epiH');
ok([...app.matchAll(/\.innerHTML\s*=\s*([^\n]*)/g)].every(m => /^\w+\([^\n]*\)\.t;$/.test(m[1])), 'innerHTML solo recibe lo que arma epiH («función(…).t»)');
ok([...index.matchAll(/\.innerHTML\s*=\s*([^\n]*)/g)].every(m => !/"\s*\+|\+\s*"/.test(m[1].split('e.querySelector')[0])), 'index.html no une textos dentro de innerHTML → usa textContent');
const sinNotas = app.replace(/\/\*[\s\S]*?\*\//g, '');
const pegados = [...sinNotas.matchAll(/["']<\/?[a-z][^"'\n]*["']\s*\+|\+\s*["'](?:[^"'\n]*>)?<\/?[a-z]/gi)].map(m => m[0].slice(0, 60)).filter(x => !/^'<svg/.test(x));
ok(!pegados.length, 'ningún documento se arma sumando textos ("<b>"+x) → escribe epiH`<b>${x}</b>`' + (pegados.length ? ' → ' + pegados.join(' · ') : ''));
const href = [...sinNotas.matchAll(/\bhref=\{([^\n]{0,80})/g)].map(m => m[1]), malos = href.filter(h => !/^(epiEnlace\(|driveOpen\(|abre\}|schedWaLink\(|tab==="hoy"\?HOSP_CO_HOY:HOSP_CO_MANANA\})/.test(h));
ok(href.length > 8 && !malos.length, 'cada enlace pasa por epiEnlace o driveOpen (' + href.length + ')' + (malos.length ? ' → ' + malos.join(' · ') : ''));
ok([...sinNotas.matchAll(/window\.open\(([^\n]{0,20})/g)].every(m => /^(""|epiEnlace\()/.test(m[1])), 'cada ventana que se abre con una dirección también');
const plant = [...app.matchAll(/epiH`((?:[^`$]|\$(?!\{)|\$\{[^`]*?\})*)/g)].map(m => m[1]).join('\n');
ok(!/=\$\{/.test(plant), 'en epiH, el valor de un atributo va siempre entre comillas');
ok([...plant.matchAll(/(href|src)=['"]\$\{([^}]*)/g)].every(m => m[1] === 'href' ? m[2] === 'abre' : /^(driveThumb\(|LOGO_STAMP$)/.test(m[2])), 'en epiH, una dirección sale de driveOpen o driveThumb');

/* ── 2 · Las funciones de verdad ── */
const trozo = (de, a) => { const i = app.indexOf(de), j = app.indexOf(a, i + 1); if (i < 0 || j < 0) throw new Error('no encuentro ' + de); return app.slice(i, j); };
const fn = x => trozo('\nfunction ' + x + '(', '\n}') + '\n}\n';
const linea = x => { const i = app.indexOf('\nfunction ' + x + '('); if (i < 0) throw new Error('no encuentro ' + x); return app.slice(i, app.indexOf('\n', i + 1)) + '\n'; };
let ventana;
const c = vm.createContext({ console, setTimeout() {}, alert() {}, LOGO_STAMP: 'data:image/png;base64,AA==', TRAD_SINGLE_PHOTOS: [], TRAD_EXTRA_PHOTOS: [], photoFilled: v => !!v, vendorDisplay: v => v.name, todayStr: () => '2026-01-01', epiMoney: v => 'Q' + v, normalize: String, useScreen: () => ({}),
  window: { open: () => (ventana = { t: '', document: { write(x) { ventana.t += x; }, close() {} }, print() {}, focus() {} }) } });
vm.runInContext(trozo('/* ═══ TEXTOS Y DIRECCIONES', '/* Imagen de Drive/base64') + fn('fmtDate') + trozo('const EN_CAT', '/* ─── Executive Summary') + trozo('var FOTOS_CON_LUGAR', 'async function uploadMedia')
  + fn('camposDeFoto') + trozo('/* Spanish number-to-words', '\nfunction printContract(') + fn('printContract') + fn('advContracts') + linea('advStart') + linea('advIsPlanilla') + linea('advCuota') + 'var ADV_DEFAULT_START="";'
  + fn('pgFocusMatch') + fn('pgFocusTechs') + linea('pgMoney') + linea('pgTipoLabel') + fn('printComprobante') + fn('pgComprobanteCardHTML')
  + 'function pdfCompleto(rep){ var vn=rep.reportadoPor||"—", inv=rep.inventario||[], danios=rep.danios||[], isCl=true;' + trozo('  function exportPDF() {', '\n  }\n') + '\n  }\n exportPDF(); }', c);
const F = 'https://drive.google.com/uc?id=AAAAAAAAAAAAAAAAAAAAAAAA&export=view', IMG = 'data:image/png;base64,iVBORw0KGgo=';
const REP = { id: '1700000000000', createdAt: 1700000000000, propiedad: 'Torre Ñ 1', categoria: 'Limpieza tradicional', fecha: '2026-01-02', reportadoPor: 'Ana', total: '100', pagadoPor: 'Spacio', comentarios: 'nota', descripcion: 'trabajo', qaStatus: 'aprobada', qaComentario: 'bien', qaRespuesta: 'va', hayDanios: true,
  fotoAntes: [F], fotoDespues: [IMG], fotoUniforme: F, fotoPisoGeneral: F, fotosHabitaciones: [F], fotosBanos: [{ ducha: F, inodoro: IMG }], fotosVentanas: [F], fotosAlgoNuevo: F, factura: { name: 'f', type: 'image/png', data: IMG },
  inventario: [{ name: 'vaso', estado: 'ok', cantidad: '2', foto: F }], danios: [{ desc: 'mesa', tipo: 'x', origen: 'uso', reparacion: 'pintar', quienPaga: 'Huésped', costo: '5', comentarios: 'c', fotos: [F], fotos2: [IMG] }] };
const ADV = { vendorName: 'Ana Ñ', contracts: [{ monto: 100, cuotas: 4, cobroSemanal: 25, dpiNumber: '0', fechaDeposito: '2026-01-02', firma: IMG, contractText: 'Uno\n\nDos', comprobanteDeposito: { url: F, type: 'image/png', name: 'a' } }, { monto: 50, cuotas: 2, cobroSemanal: 25, dpiNumber: '0', fechaDeposito: '2026-01-02', firma: F, comprobanteDeposito: { url: F, type: 'application/pdf', name: 'b' } }] };
const t = k => ({ vendorEmail: k + '@prueba.test', vendorName: k, subtotal: 10, adelanto: 1, neto: 9, trabajos: [{ propiedad: 'P', fecha: '2026-01-02', categoria: 'C', monto: 10 }] });
const PAGO = { folio: 'CP-1', tipo: 'lote', fechaPago: '2026-01-02', rangoDesde: '2026-01-01', rangoHasta: '2026-01-02', soporte: { url: F, type: 'image/png', name: 's' }, tecnicos: [t('a'), t('b')] }, EMP = { name: 'Empresa', nit: '1' };
const DOCS = {
  'PDF completo': [() => ({ r: REP }), d => { c.pdfCompleto(d.r); return ventana.t; }],
  'Reporte Airbnb': [() => ({ r: REP }), d => { c.airbnbClaimPDF(d.r, []); return ventana.t; }],
  'Reporte Airbnb sin daños': [() => ({ r: Object.assign({}, REP, { danios: [] }) }), d => { c.airbnbClaimPDF(d.r, []); return ventana.t; }],
  'contrato de adelanto': [() => ({ a: ADV }), d => { c.printContract(d.a); return ventana.t; }],
  'comprobante impreso': [() => ({ p: PAGO, e: EMP }), d => { c.printComprobante(d.p, d.e); return ventana.t; }],
  'comprobante con PDF': [() => ({ p: Object.assign({}, PAGO, { soporte: { url: F, type: 'application/pdf', name: 's' } }), e: EMP }), d => { c.printComprobante(d.p, d.e); return ventana.t; }],
  'comprobante en imagen': [() => ({ p: PAGO, e: EMP }), d => c.pgComprobanteCardHTML(d.p, d.e).t]
};
const copia = x => JSON.parse(JSON.stringify(x));
/* Las etiquetas y atributos que un navegador vería. */
function etiquetas(h) {
  const r = []; let i = 0;
  while ((i = h.indexOf('<', i)) >= 0) {
    const m = /^<(\/?[a-z][^\s>/]*)/i.exec(h.slice(i, i + 60)); if (!m) { i++; continue; }
    const e = { tag: m[1].toLowerCase(), at: {} }; i += m[0].length;
    for (;;) {
      while (/[\s/]/.test(h[i] || '')) i++;
      if (i >= h.length || h[i] === '>') break;
      const a = /^[^\s=>/]+/.exec(h.slice(i, i + 200)); if (!a) { i++; continue; } i += a[0].length; let v = '';
      if (h[i] === '=') { i++; const q = h[i]; if (q === '"' || q === "'") { const j = h.indexOf(q, i + 1); v = h.slice(i + 1, j < 0 ? h.length : j); i = j < 0 ? h.length : j + 1; } else { const b = /^[^\s>]*/.exec(h.slice(i))[0]; v = b; i += b.length; } }
      e.at[a[0].toLowerCase()] = v;
    }
    r.push(e); i++;
  }
  return r;
}
const abre = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]);
const hojas = (x, ruta, van) => { if (x && typeof x === 'object') Object.keys(x).forEach(k => hojas(x[k], ruta.concat(k), van)); else van.push(ruta); return van; };
const pon = (x, ruta, v) => { const o = copia(x); let y = o; ruta.slice(0, -1).forEach(k => { y = y[k]; }); y[ruta[ruta.length - 1]] = v; return o; };
const RAROS = [`x'"><zzz onzzz=1>`, `https://a.test/b' onzzz='1`, `https://a.test/b" onzzz="1`, 'javascript:zzz', ' JaVaScRiPt:zzz', 'data:text/html,<zzz>', 'data:image/svg+xml,<zzz onzzz=1>', `</style></title><zzz>`, [`<zzz>`], ['javascript:zzz'], { a: '<zzz>' }];
const DIR = /^(https:\/\/|data:image\/png;)/;
for (const [nombre, [datos, pinta]] of Object.entries(DOCS)) {
  const base = copia(datos()), normal = pinta(copia(base)), malas = []; let van = 0;
  hojas(base, [], []).forEach(ruta => RAROS.forEach(v => {
    let h; try { h = pinta(pon(base, ruta, v)); } catch (e) { return; }   // un dato con otra forma puede no dibujarse; nunca se dibuja mal
    van++; const e = etiquetas(h);
    if (e.some(x => /zzz/.test(x.tag) || Object.keys(x.at).some(a => /zzz/.test(a)) || ['href', 'src'].some(a => a in x.at && x.at[a] !== '' && !DIR.test(x.at[a])))) malas.push(ruta.join('.') + ' ← ' + JSON.stringify(v));
  }));
  ok(van > 40 && !malas.length, nombre + ': cada dato sale como texto (' + van + ' casos)' + (malas.length ? ' → ' + malas.slice(0, 5).join(' · ') : ''));
  ok(!/undefined|\[object/.test(normal) && etiquetas(normal).length > 10 && !/&lt;(div|b|p|span|table|img|section)/.test(normal), nombre + ': un documento normal sale completo');
}
const TEXTO = `Baño "nuevo" & 'viejo': 2 < 3 > 1, ¿sí? —Ñandú\nsegunda línea`;
const sale = (h, x) => abre(h).includes(x);
c.pdfCompleto(Object.assign({}, REP, { descripcion: TEXTO })); ok(sale(ventana.t, TEXTO) && ventana.t.includes('&amp; &#39;viejo&#39;'), 'tildes, comillas, saltos de línea, & y < > salen tal como se escribieron');
c.airbnbClaimPDF(Object.assign({}, REP, { descripcion: TEXTO }), []); ok(sale(ventana.t, TEXTO), 'también en el texto original del reporte de Airbnb');
c.printContract(Object.assign({}, ADV, { vendorName: `Ana "O'Neil" & hija` })); ok(sale(ventana.t, `Ana "O'Neil" & hija`), 'y en el nombre del contrato');
ok(/^<html><head><meta charset='UTF-8'><meta http-equiv='Content-Security-Policy' content="default-src 'none'; img-src https: data:;/.test(abre(ventana.t)) && !/script-src/.test(ventana.t), 'el documento solo muestra: no corre nada propio');

/* ── 3 · Las direcciones: la misma regla en la página y al guardar ── */
const s = vm.createContext({}); vm.runInContext(lee('apps-script/enlaces.js'), s);
const PDF = 'data:application/pdf;base64,JVBERi0=';
const SI = [F, 'https://docs.spacioam.com/index.html?firmar=a-1&x=%20', IMG, 'data:image/jpeg;base64,/9j/', 'data:image/heic;base64,AA', PDF, 'data:video/quicktime;base64,AA', 'data:application/octet-stream;base64,AA'], NO = ['javascript:zzz', ' javascript:zzz', 'java\nscript:zzz', 'JAVASCRIPT:zzz', '\u0001javascript:zzz', 'vbscript:zzz', 'data:text/html,zzz', 'data:text/html;x=image/png;base64,AA', 'data:image/svg+xml;base64,AA', 'data:,zzz', 'blob:https://a.test/1', 'file:///a', '//a.test', 'a.test', 'https://a.test/ <b>', '', ['javascript:zzz'], { x: 1 }, 5, null, undefined];
ok(SI.every(u => c.epiEnlace(u) === u && s.epiEnlace_(u) === u), 'las facturas, fotos, videos y documentos de Epi se abren y se guardan');
ok(NO.every(u => c.epiEnlace(u) === undefined && c.driveOpen(u) === undefined && c.driveThumb(u) === undefined && s.epiEnlace_(u) === ''), 'cualquier otra cosa no se abre ni se guarda');
ok(c.epiEnlace('http://a.test/b') === 'https://a.test/b' && s.epiEnlace_('http://a.test/b') === 'https://a.test/b', 'una dirección http pasa a https');
ok(c.driveOpen(F) === 'https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA/view' && /thumbnail\?id=A+&sz=w400$/.test(c.driveThumb(F)), 'las de Drive siguen abriendo en su visor');
ok(String(c.EPI_RX_ARCHIVO) === String(s.EPI_RX_ARCHIVO_), 'la página y el Apps Script tienen la misma regla');
const limpio = JSON.stringify(s.epiConEnlaces_(copia(REP)));
ok(limpio === JSON.stringify(REP) && JSON.stringify(s.epiConEnlaces_(copia([ADV, PAGO]))) === JSON.stringify([ADV, PAGO]), 'un reporte, un adelanto y un pago normales se guardan iguales');
const J = 'javascript:zzz', q = s.epiConEnlaces_({ id: 1, descripcion: J, factura: { name: J, data: J, url: J }, fotoAntes: [J, F], fotosBanos: [{ ducha: J, inodoro: F }], danios: [{ desc: J, fotos: [J], video: { url: J, data: J } }], inventario: [{ name: J, foto: J }], firma: J, dpiPhoto: J, total: 5, paid: false, x: null });
ok(q.factura.data === '' && q.factura.url === '' && q.fotoAntes.join() === ',' + F && q.fotosBanos[0].ducha === '' && q.fotosBanos[0].inodoro === F && q.danios[0].fotos[0] === '' && q.danios[0].video.url === '' && q.inventario[0].foto === '' && q.firma === '' && q.dpiPhoto === '', 'el reporte se guarda y la dirección que no se puede abrir queda vacía');
ok(q.descripcion === J && q.factura.name === J && q.danios[0].desc === J && q.total === 5 && q.paid === false && q.x === null, 'los textos, los montos y lo demás no cambian');

/* ── 4 · Los tres caminos que guardan pasan por ahí ── */
const cod = lee('apps-script/Código.js'), pagos = lee('apps-script/pagosguardar.js');
ok(/\n  rep = epiConEnlaces_\(rep\);[^\n]*\n  var fotosBlob = \{\};/.test(cod), 'un reporte se guarda con epiConEnlaces_');
ok(/if \(esDinero\) \{[\s\S]{0,400}?value = epiConEnlaces_\(value\)/.test(cod), 'un adelanto también');
ok(/function pggGuardar_\([\s\S]{0,300}?lista = epiConEnlaces_\(lista\)/.test(pagos), 'y un pago también');
console.log(fallo ? 'Falló.' : n + ' comprobaciones en verde.');
process.exit(fallo);
