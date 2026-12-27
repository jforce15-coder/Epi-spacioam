/* El contrato de adelanto se hace con los archivos de Docs (emails.js, docs-store.js y sheets-sync.js). Esta prueba corre las
   funciones de app.jsx con esos archivos de verdad y un servidor de mentira, sin red, y falla si Docs deja de dar algo que Epi usa.
   node .github/docs-adelanto.js <carpeta de Docs-spacioam> [carpeta de Epi] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const DOCS = process.argv[2], EPI = process.argv[3] || path.join(__dirname, '..');
if (!DOCS) { console.log('::error::Falta la carpeta de Docs-spacioam.'); process.exit(1); }
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const app = fs.readFileSync(path.join(EPI, 'app.jsx'), 'utf8'), i = app.indexOf('var DOCS_HOST ='), j = app.indexOf('function docsFirmaTs('), k = app.indexOf('/* Tarjeta de estado de un contrato en Docs');
if (i < 0 || j < i || k < j) { console.log('::error::No encuentro el bloque de Docs en app.jsx.'); process.exit(1); }
const T = '@prueba.test', ADV = { id: 'adv_1', vendorName: 'Ana Prueba', vendorEmail: 'Ana' + T, dpiNumber: '0000', monto: 100, cuotas: 4 };
let pedidos, hoja, falla;
const abrir = () => { pedidos = []; hoja = {}; falla = {}; const ls = {}, w = { crypto: crypto.webcrypto, addEventListener() {}, dispatchEvent() {} };
  const c = vm.createContext({ window: w, console, setTimeout, clearTimeout, Promise, Date, Math, JSON, Uint8Array, AbortController, Event: class {}, encodeURIComponent, todayStr: () => '2026-01-01', advCuota: () => 25, advIsPlanilla: () => false, buildContractText: a => 'Yo, ' + a.vendorName,
    localStorage: { getItem: x => (x in ls ? ls[x] : null), setItem: (x, v) => { ls[x] = String(v); }, removeItem: x => { delete ls[x]; }, key: n => Object.keys(ls)[n], get length() { return Object.keys(ls).length; } },
    document: { addEventListener() {}, createElement: () => ({}), head: { appendChild: s => { vm.runInContext(fs.readFileSync(path.join(DOCS, new URL(s.src).pathname), 'utf8'), c, { filename: s.src }); setTimeout(s.onload, 0); } } },
    fetch: async (u, o) => { const p = JSON.parse(o.body), r = falla[p.action] || (p.action === 'crearDoc' ? { ok: true, doc: hoja[p.doc.id] = p.doc } : p.action === 'getDoc' ? { ok: true, doc: hoja[p.id] || null } : p.action === 'cambiarDoc' ? { ok: true, doc: Object.assign(hoja[p.id], p.cambios) } : { ok: true }); pedidos.push(p); return { json: async () => JSON.parse(JSON.stringify(r)) }; } });
  vm.runInContext(app.slice(i, j), c); return c; };
const caso = async (m, f) => { try { await f(); } catch (e) { ok(false, m + ' → ' + e.message); } }, mal = async f => { try { await f(); return ''; } catch (e) { return e.message; } }, acc = () => pedidos.map(p => p.action).join(' ');
(async () => {
  await caso('lo que se usa', async () => { const c = abrir(); await c.docsLib(); const w = c.window, de = { D: w.Docs, S: w.SpacioSync, 'window.Docs': w.Docs, 'window.SpacioSync': w.SpacioSync, 'window.SpacioEmails': w.SpacioEmails };
    const usos = [...new Set([...app.slice(i, k).matchAll(/(?<![\w.])(D|S|window\.Docs|window\.SpacioSync|window\.SpacioEmails)\.([a-zA-Z]+)\s*\(/g)].map(m => m[1] + '.' + m[2]))], falta = usos.filter(u => { const n = u.lastIndexOf('.'); return typeof de[u.slice(0, n)][u.slice(n + 1)] !== 'function'; });
    ok(usos.length > 4 && !falta.length, 'Docs da todo lo que Epi usa: ' + usos.join(' ') + (falta.length ? ' → falta ' + falta.join(' ') : '')); });
  await caso('crear', async () => { const c = abrir(), r = await c.docsCrearAdelanto(ADV), d = hoja[r.id];
    ok(acc() === 'crearDoc upsertContrato enviarCorreo', 'crea el documento, anota su fila y manda el correo de firma → ' + acc());
    ok(d.tipo === 'emp_adelanto' && d.firmantes.length === 1 && d.firmantes[0].email === 'ana' + T && d.epiAdelantoId === 'adv_1' && /^SAM-E/.test(d.folio) && /Ana Prueba/.test(d.edits.cuerpo), 'el contrato lleva al técnico, el folio de Epi y su texto');
    ok(r.folio === d.folio && r.estado === 'enviado' && r.correo === true && r.url.endsWith('?firmar=' + r.id) && pedidos[2].to === 'ana' + T, 'y el adelanto guarda su enlace de firma'); });
  await caso('sin guardar', async () => { const c = abrir(); falla.crearDoc = { ok: false, error: 'sin_permiso' }; const m = await mal(() => c.docsCrearAdelanto(ADV)); ok(/administración/.test(m) && acc() === 'crearDoc', 'si Docs no lo guarda, no sale el correo y se dice qué hacer → ' + m); });
  await caso('sin correo', async () => { const c = abrir(); falla.enviarCorreo = { ok: false, error: 'cupo' }; const r = await c.docsCrearAdelanto(ADV); ok(r.correo === false && r.correoError === 'cupo', 'si el correo no sale, el contrato queda y Epi lo sabe'); });
  await caso('recordar y cancelar', async () => { const c = abrir(), a = Object.assign({}, ADV, { docs: await c.docsCrearAdelanto(ADV) }); pedidos = [];
    ok(await c.docsRecordar(a) && acc() === 'getDoc enviarCorreo', 'el recordatorio sale'); pedidos = [];
    ok(await c.docsCancelar(a, 'x') && hoja[a.docs.id].estado === 'cancelado' && pedidos.some(p => p.action === 'enviarCorreo' && p.to === 'ana' + T), 'cancelar cierra el contrato en Docs y avisa al técnico');
    hoja[a.docs.id].estado = 'enviado'; falla.cambiarDoc = { ok: false, error: 'x' }; ok(/No se canceló/.test(await mal(() => c.docsCancelar(a, 'x'))), 'si Docs no lo cancela, se dice'); });
  process.exit(fallo);
})();
