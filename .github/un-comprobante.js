/* Un trabajo va en un solo comprobante. Con los mismos dobles de permisos-equipo.js: el servidor entero por route(), y las
   funciones de pagar de app.jsx contra ese servidor, con una o dos pantallas a la vez. Sin red.
   node .github/un-comprobante.js [carpeta] [app.jsx de otra versión] */
const fs = require('fs'), path = require('path');
const { mundo, ROBOT } = require('./permisos-equipo.js'), RAIZ = path.resolve(process.argv[2] || '.'), OTRA = process.argv[3];
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const T = '@prueba.test', DIA = '2026-12-01', corre = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
let hora = 1000; const comp = (id, reps, mas) => Object.assign({ id, folio: 'CP-2026-' + id.replace(/\D/g, '').padStart(4, '0'), createdAt: ++hora, tecnicos: [{ vendorEmail: 'ana' + T, vendorName: 'Ana', trabajos: reps.map(repId => ({ repId, monto: 10 })) }] }, mas);
const M = lista => { const w = mundo({ cfg: undefined }); w.cfg.push(['pagos', JSON.stringify(lista || [])], ['pagos_n', '1']); return w; };
const manda = (w, q, lista, mas) => w.pide(q === 'robot' ? '' : q, Object.assign({ action: 'guardarPagos', lista, porPagar: lista.map(p => p.id) }, q === 'robot' ? { robot: ROBOT } : {}, mas));
const hay = w => w.cfg.filter(f => /^pagos(_\d+)?$/.test(f[0])).reduce((a, f) => a.concat(JSON.parse(f[1])), []), ids = w => hay(w).map(p => p.id).sort().join(), DICE = /ya está pagado en otro comprobante|ya están pagados en otro comprobante/;

/* 1. El servidor. SRV: ya sabe comparar los trabajos; sin eso solo se prueba lo que la página cuida sola. */
const SRV = !!mundo().cx.pggRepetidos_, bita = w => (w.hojas.Bitacora || Object.values(w.hojas).flat()).filter(f => /Para revisar: comprobante/.test(String(f))).length;
if (SRV) {
for (const q of ['jefa', 'segundo', 'robot']) {
  { const w = M([comp('p1', [1, 2])]), r = manda(w, q, [comp('p2', [2, 3])]); ok(r.ok && r.data.guardado === false && r.data.descartados.join() === 'p2' && DICE.test(r.data.motivo) && /\(1 trabajo\)/.test(r.data.motivo) && ids(w) === 'p1', q + ': un trabajo de otro comprobante no entra en uno nuevo, y dice cuántos'); }
  { const w = M([comp('p1', ['1', 2])]), r = manda(w, q, [comp('p2', [1, '2.0']), comp('p3', [7])]); ok(r.data.descartados.join() === 'p2' && /\(2 trabajos\)/.test(r.data.motivo) && ids(w) === 'p1,p3', q + ': el número escrito de otra forma es el mismo, y lo demás se guarda'); }
  { const w = M(), a = comp('p1', [1]), b = comp('p2', [1]), r = manda(w, q, [b, a]); ok(r.data.descartados.join() === 'p2' && ids(w) === 'p1', q + ': si llegan juntos, queda el primero que se hizo'); }
  { const w = M(), r = manda(w, q, [comp('p1', [4, 4])]); ok(r.data.descartados.join() === 'p1' && !hay(w).length && /dos veces en el mismo/.test(r.data.motivo) && !DICE.test(r.data.motivo), q + ': tampoco dos veces en el mismo, y lo dice con sus palabras'); }
  { const w = M(), a = comp('p1', [1]); const r1 = manda(w, q, [a]), r2 = manda(w, q, [a]); ok(r1.data.guardado === true && r2.ok && r2.data.guardado === true && !r2.data.descartados && ids(w) === 'p1', q + ': repetir el mismo envío sigue bien'); }
  { const w = M([comp('p1', [1])]); w.cfg.push(['pagos_anulados', JSON.stringify([{ id: 'p1' }])]); const r = manda(w, q, [comp('p2', [1])]); ok(r.data.guardado === true && hay(w).some(p => p.id === 'p2'), q + ': el trabajo de uno anulado se puede pagar'); }
}
{ const w = M([comp('p1', [1])]), r = manda(w, 'jefa', [comp('p2', [1])], { borrar: ['p1'] }); ok(r.data.guardado === true && ids(w) === 'p2', 'si el anterior se quita en el mismo pedido, el nuevo entra'); }
{ const w = M([comp('p1', [1])]), r = manda(w, 'segundo', [comp('p2', [1])], { borrar: ['p1'] }); ok(r.data.descartados.includes('p2') && ids(w) === 'p1', 'administrador secundario: no quita el anterior, y el nuevo no entra'); }
{ const w = M(), N = (id, k) => ({ id, nomKey: k, nomina: {}, createdAt: 1, tecnicos: [{ trabajos: [{ repId: '' }, { repId: '' }] }] }), r = manda(w, 'jefa', [N('n1', 'a'), N('n2', 'b')]); ok(r.data.guardado === true && hay(w).length === 2, 'la planilla no lleva trabajos: entra igual'); }
{ const w = M([comp('p1', [1]), comp('p2', [1])]), r = manda(w, 'jefa', hay(w)); ok(r.data.guardado === true && ids(w) === 'p1,p2', 'lo que ya estaba guardado no se toca'); }
{ const w = M(); manda(w, 'jefa', [comp('p1', [1])]); ok(w.flush === true, 'se escribe antes de soltar el candado'); }
/* Los que llegan con sus trabajos ya pagados (sin «porPagar») */
for (const q of ['jefa', 'segundo']) {
  { const w = M([comp('p1', [1])]), a = comp('p2', [1, 2]), r = manda(w, q, [a], { porPagar: undefined }); ok(r.data.guardado === true && ids(w) === 'p1,p2' && bita(w) === 1, q + ', ya pagados: si una parte está en otro, entra y se anota'); manda(w, q, [a], { porPagar: undefined }); ok(bita(w) === 1, q + ', ya pagados: repetirlo no lo anota otra vez'); }
  { const w = M([comp('p1', [1]), comp('p3', [2])]), r = manda(w, q, [comp('p2', [1, 2])], { porPagar: undefined }); ok(r.data.descartados.join() === 'p2' && ids(w) === 'p1,p3', q + ', ya pagados: si todos están en otros, no entra'); }
  { const w = M(), r = manda(w, q, [comp('p1', [4, 4])], { porPagar: undefined }); ok(r.data.guardado === true && bita(w) === 1, q + ', ya pagados: el mismo número dos veces entra y se anota'); }
}
}

/* 2. La página contra ese servidor. nav: lo guardado en ese navegador; con el mismo se abre Epi otra vez. */
const entre = (app, a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); if (i < 0 || j < 0) throw new Error('No encuentro ' + a); return app.slice(i, j); };
const REPS = nums => (nums || [1, 2, 3]).map((id, n) => ({ id, fecha: DIA, propiedad: 'Casa ' + (n + 1), categoria: 'Ajuste', reportadoPor: 'ana' + T, total: '10', paid: false }));
function pantalla(w, quien, o = {}) {
  const app = fs.readFileSync(o.app || path.join(RAIZ, 'app.jsx'), 'utf8'), nav = o.nav || {}, p = { nav, avisos: [], correos: [], abierto: null, guarda: [], red: true, reps: o.reps || REPS(), pagos: [], msg: '' }, vieja = !app.includes('function pagarCon(');
  const pagar = app.includes('  /* Guarda comprobantes (los nuevos') ? '  /* Guarda comprobantes (los nuevos' : '  /* Avisa por correo a cada persona incluida';
  const cod = [entre(app, 'function pg_load(){', 'function pgFocusMatch('), entre(app, '  async function svPagos(', '  /* Preferencias de notificaciones'), entre(app, pagar, '  function qaUpdate('),
    'function abre(d){' + entre(app, '      var pgSheet=(d.pagos', '      setNomAjustes(') + '}',
    entre(app, 'async function pgVerificar(', '/* ─── Rescate del historial'), 'async function restaura(prev){' + entre(app, '    var total=prev.nuevos.length+(pagos||[]).length;', '\n  return (').replace(/\}\s*$/, '') + '}',
    'async ' + entre(app, 'function buscar(){\n    setBusy(true); setMsg("");\n    try{\n      var cfg=await apiCall("getConfig")', '\n  return (')].join('\n');
  const upsert = async r => { await null; p.reps = p.reps.map(x => (x.id === r.id ? r : x)); p.guarda.push(r.id + ':' + r.paid); };
  const dobles = { IS_CLAUDE_SANDBOX: false, V_FUERA: 'fuera', EPI_YO: { principal: quien === 'jefa', papel: quien === 'segundo' ? 'admin_secundario' : 'admin', ficha: 'x' }, localStorage: { getItem: k => (k in nav ? nav[k] : null), setItem(k, v) { if (o.lleno) throw new Error('lleno'); nav[k] = String(v); }, removeItem(k) { delete nav[k]; } },
    alert: t => p.avisos.push(t), window: { confirm: t => { p.confirma = t; return true; } }, useState: x => [x, () => {}], useEffect: f => { p.efecto = f; }, useRef: () => ({ get current() { return { reps: p.reps, vendors: dobles.vendors, pagos: p.pagos }; }, set current(x) {} }), setBusy() {}, setPrev() {}, setTxt() {}, setMsg: t => { p.msg = t; }, setTimeout: f => setImmediate(f),
    salvageArray: x => (typeof x === 'string' ? JSON.parse(x) : x), todayStr: () => DIA, SCHED: { hoyGT: () => '2026-12-27' }, fmtDate: x => x, epiMoney: n => 'Q' + n, isDanos: () => false, isPayable: () => true, vendors: [{ id: 'v3', name: 'Ana', email: 'ana' + T }], props: [], adelantos: [], adminName: quien,
    repMatchesVendor: (r, v) => r.reportadoPor === v.email, vendorDisplay: v => v.name, vendorEmailSet: v => [v.email], autoTarifa: () => ({}), tarifaTrabajo: () => 0, advanceChargeFor: () => 0, weekKeyOf: () => 's', resolveNotifRecipients: (a, b, c) => c, notifyTemplate: (a, b, c) => p.correos.push(c.folio),
    setPagoDetail: x => { p.abierto = typeof x === 'function' ? x(p.abierto) : x; }, setPagos: x => { p.pagos = typeof x === 'function' ? x(p.pagos) : x; }, onUpsert: upsert, upsert,
    apiCall: async (action, c) => { if (action === 'logEvento') { if (c.tipo === 'pagos') p.anota = c.detalle; return {}; } if (p.espera) await p.espera; if (!p.red) throw new Error('sin red'); const no = t => Object.assign(new Error(t), { contesto: true }); if (p.vencida) throw no('Error: session');
      const r = w.pide(quien, Object.assign({ action }, JSON.parse(JSON.stringify(c || {})))); if (p.sinVuelta) throw new Error('sin red'); if (!r.ok) throw no(r.error); return r.data; } };
  const nombres = Object.keys(dobles);
  /* reps y pagos se leen al llamar, como en cada dibujo de la pantalla */
  const f = new Function('p', ...nombres, 'with ({ get reps() { return p.reps; }, get pagos() { return p.pagos; } }) {\nconst onSvPagos = (v, o) => svPagos(v, o);\n' + cod + '\nreturn { markPaid, markPaidBatch, abre, restaura, buscar, pg_merge, ocupado: typeof PAGANDO === "undefined" ? {} : PAGANDO }; }')(p, ...nombres.map(n => dobles[n]));
  p.uno = (id, v) => f.markPaid(id, v); p.lote = l => f.markPaidBatch(l || p.reps, { rangoDesde: DIA, rangoHasta: DIA }); p.ocupado = f.ocupado; p.rep = id => p.reps.find(r => r.id === id); p.detiene = () => { let s; p.espera = new Promise(r => { s = r; }); return () => { p.espera = null; s(); }; };
  p.restaura = f.restaura; p.busca = f.buscar;
  p.abre = async () => { const cfg = w.pide(quien, { action: 'getConfig' }).data; f.abre({ pagos: f.pg_merge(cfg), vendors: [{ id: 'x', isAdmin: true }] }); await corre(); if (p.efecto) p.efecto(); await corre(); };
  return p;
}
/* Abre Epi otra vez en el mismo navegador, con lo que cada trabajo tenía */
const otra = async (w, p, quien, o) => { const n = pantalla(w, quien, Object.assign({ nav: p.nav, reps: p.reps.map(r => Object.assign({}, r)) }, o)); await n.abre(); return n; };
const veces = w => { const n = {}; hay(w).forEach(p => p.tecnicos.forEach(t => t.trabajos.forEach(x => { n[x.repId] = (n[x.repId] || 0) + 1; }))); return n; };
const cuadra = (w, ...ps) => ps.every(p => p.reps.every(r => !r.paid || veces(w)[r.id])), unaVez = w => Object.values(veces(w)).every(n => n === 1), correosBien = (w, ...ps) => { const f = hay(w).map(x => x.folio), c = ps.flatMap(p => p.correos); return c.every(x => f.includes(x)) && new Set(c).size === c.length; };
(async () => {
  for (const [n, toca] of [['Marcar todos', p => p.lote()], ['pagado', p => p.uno(1, true)]]) {
    const w = M(), p = pantalla(w, 'jefa'); await p.abre(); const sigue = p.detiene(); toca(p); toca(p); await corre();
    ok(p.ocupado[1] && !p.correos.length && !p.guarda.length && !p.abierto, n + ', dos toques: mientras guarda está ocupado, sin correo y sin marcar'); toca(p); sigue(); await corre();
    ok(hay(w).length === 1 && p.correos.length === 1 && p.rep(1).paid === true && p.abierto && !Object.keys(p.ocupado).length && !Object.keys(p.nav).length, n + ', dos toques: un comprobante y un correo');
    toca(p); await corre(); ok(hay(w).length === 1 && p.correos.length === 1, n + ', otro toque después: nada nuevo');
  }
  if (SRV) { const w = M(), a = pantalla(w, 'jefa'), b = pantalla(w, 'segundo'); await a.abre(); await b.abre(); const sa = a.detiene(), sb = b.detiene(); a.uno(1, true); b.lote(); await corre(); sa(); await corre(); sb(); await corre();
    ok(hay(w).length === 1 && a.correos.length === 1 && !b.correos.length && b.avisos.length === 1 && DICE.test(b.avisos[0]) && /2 trabajos sin comprobante[^]*Casa 2[^]*Casa 3/.test(b.avisos[0]) && !/Casa 1/.test(b.avisos[0]) && b.reps.every(r => !r.paid) && !b.abierto && !b.anota, 'otro administrador pagó el 1 y lote de 1, 2 y 3: no entra, y dice que el 2 y el 3 quedaron sin comprobante');
    ok(b.pagos.length === 1 && b.pagos[0].id === a.pagos[0].id, 'y su pantalla queda con el comprobante que sí está');
    await b.lote(); await corre(); ok(hay(w).length === 2 && b.correos.length === 1 && b.reps.every(r => r.paid) && /ya está en un comprobante/.test(b.confirma) && /\b2 trabajos/.test(b.anota) && unaVez(w), 'al tocar otra vez: paga los que faltan y el otro queda con su comprobante'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); const s = p.detiene(); p.uno(1, true); p.lote(); await corre(); s(); await corre(); ok(hay(w).length === 2 && unaVez(w) && p.reps.every(r => r.paid) && p.correos.length === 2, 'uno solo y luego el lote: el lote lleva los demás'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); await p.uno(1, true); await p.uno(1, false); ok(p.rep(1).paid === false && hay(w).length === 1, 'quitar «pagado»'); await p.uno(1, true); await corre();
    ok(p.rep(1).paid === true && hay(w).length === 1 && p.correos.length === 1 && /ya está en el comprobante/.test(p.avisos.pop()), 'y volver a ponerlo: queda pagado con su mismo comprobante');
    await p.uno(1, false); await p.lote([p.rep(1)]); await corre(); ok(p.rep(1).paid === true && hay(w).length === 1 && p.correos.length === 1, 'y también desde «Marcar todos»');
    await p.uno(1, false); p.red = false; await p.uno(1, true); ok(!p.rep(1).paid && /No se pudo confirmar/.test(p.avisos.pop()), 'si no se puede releer: lo dice y no cambia nada'); p.red = true;
    w.cfg.push(['pagos_anulados', JSON.stringify([{ id: hay(w)[0].id }])]); w.cache = {}; await p.uno(1, true); await corre(); ok(p.rep(1).paid && p.correos.length === 2 && p.pagos.length === 1, 'si se anuló en la hoja: se paga con uno nuevo'); }
  /* Sin red */
  { const w = M(); let p = pantalla(w, 'jefa'); await p.abre(); p.red = false; await p.lote(); await corre(); ok(!p.correos.length && /no contestó/.test(p.avisos.join()) && p.reps.every(r => !r.paid) && !p.abierto, 'sin red: lo dice, y nada queda pagado');
    p.red = true; p = await otra(w, p, 'jefa'); ok(hay(w).length === 1 && p.reps.every(r => r.paid) && p.correos.length === 1 && !Object.keys(p.nav).length, 'al abrir otra vez con red: queda guardado, pagado y con un correo'); p = await otra(w, p, 'jefa'); ok(!p.correos.length && !p.guarda.length, 'y no se repite'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); p.red = false; await p.uno(1, true); p.red = true; await p.uno(1, true); await corre(); ok(hay(w).length === 1 && p.rep(1).paid && p.correos.length === 1, 'sin red y otro toque con red: el mismo comprobante');
    p.red = false; await p.uno(2, true); p.red = true; await p.lote(); await corre(); ok(hay(w).length === 3 && unaVez(w) && p.reps.every(r => r.paid) && p.correos.length === 3 && /Se manda otra vez 1/.test(p.confirma), 'y desde el lote: van los dos, cada trabajo una vez'); }
  { const w = M(); let p = pantalla(w, 'jefa'); await p.abre(); p.sinVuelta = true; await p.lote(); ok(hay(w).length === 1 && p.reps.every(r => !r.paid) && !p.correos.length, 'se guardó pero no llegó la respuesta: aquí sigue pendiente'); p = await otra(w, p, 'jefa'); ok(hay(w).length === 1 && p.reps.every(r => r.paid) && p.correos.length === 1, 'y al abrir otra vez: pagado y con su correo'); }
  { const w = M(); let p = pantalla(w, 'jefa'); await p.abre(); p.sinVuelta = true; await p.uno(1, true); p = pantalla(w, 'jefa', { nav: p.nav, reps: [] }); await p.abre(); ok(p.correos.length === 1 && Object.keys(p.nav).length === 1, 'si el trabajo todavía no carga: espera'); p.reps = REPS([1]); p.efecto(); await corre(); ok(p.rep(1).paid && p.correos.length === 1 && !Object.keys(p.nav).length, 'y se marca cuando carga'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); p.vencida = true; await p.uno(1, true); ok(/Epi contestó: tu sesión venció/.test(p.avisos.join()) && !/no contestó/.test(p.avisos.join()) && !p.rep(1).paid && !p.correos.length, 'si contestó que la sesión venció: dice eso'); }
  if (SRV) { const w = M(), a = pantalla(w, 'segundo'); let p = pantalla(w, 'jefa'); await a.abre(); await p.abre(); p.red = false; await p.lote(); await a.uno(1, true); p.red = true; p = await otra(w, p, 'jefa');
    ok(hay(w).length === 1 && p.reps.every(r => !r.paid) && !p.correos.length && /2 trabajos sin comprobante[^]*Casa 2[^]*Casa 3/.test(p.avisos.join()) && JSON.parse(p.nav.sam_pagos_fuera)[0].p.tecnicos[0].trabajos.length === 3, 'lote sin red, otro paga el 1 y vuelve la red: dice cuáles quedaron sin comprobante y conserva la copia');
    p = await otra(w, p, 'jefa'); ok(!p.avisos.length && p.nav.sam_pagos_fuera, 'la copia no se manda otra vez'); await p.lote(); await corre(); ok(p.reps.every(r => r.paid) && unaVez(w) && hay(w).length === 2 && p.correos.length === 1, 'y se pagan los que faltan'); }
  { const w = M(), p = pantalla(w, 'jefa', { reps: REPS([1, 1, 2]) }); await p.abre(); await p.lote(); await corre(); ok(hay(w).length === 1 && unaVez(w) && p.correos.length === 1 && /el mismo número que otro en Reportes/.test(p.confirma) && !p.avisos.length && cuadra(w, p), 'el mismo número dos veces en Reportes: se paga uno y lo dice'); await p.uno(1, false); await p.uno(1, true); ok(/dos trabajos con el mismo número/.test(p.avisos.join()) && hay(w).length === 1, 'y uno por uno, también lo dice'); }
  { const w = M(), p = pantalla(w, 'jefa', { lleno: true }); await p.abre(); await p.lote(); await corre(); ok(p.reps.every(r => r.paid) && p.correos.length === 1, 'sin espacio en el navegador: se paga igual'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); const s = p.detiene(); p.uno(1, true); p.uno(2, true); await corre(); s(); await corre(); ok(hay(w).length === 2 && p.pagos.length === 2 && p.correos.length === 2, 'dos trabajos distintos seguidos: cada uno con el suyo'); }
  if (SRV) { const w = M(), a = pantalla(w, 'segundo'), b = pantalla(w, 'jefa'); await a.abre(); await b.abre(); await a.uno(1, true); await a.uno(2, true); const s = b.detiene(); b.uno(1, true); b.uno(2, true); b.uno(3, true); await corre(); s(); await corre(); ok(hay(w).length === 3 && b.correos.length === 1 && b.pagos.length === 3 && b.avisos.length === 2, 'dos repetidos y uno bueno: entra el bueno y la pantalla queda igual que la hoja');
    b.reps.push(Object.assign(REPS([4])[0])); await b.uno(4, true); await corre(); ok(hay(w).length === 4, 'y se puede seguir pagando'); }
  if (SRV) { const w = M([comp('p1', [1, 2])]), p = pantalla(w, 'jefa'); await p.abre(); await p.restaura({ nuevos: [comp('q1', [1, 2]), comp('q2', [3])] }); ok(/^Restaurados 1 comprobantes/.test(p.msg) && /1 no se guardó/.test(p.msg) && /Confirmado/.test(p.msg) && ids(w) === 'p1,q2', 'Restaurar: cuenta los que sí entraron'); await p.restaura({ nuevos: [comp('q3', [1])] }); ok(/^No se restauró ninguno/.test(p.msg), 'Restaurar: ninguno');
    p.nav.sam_pagos = JSON.stringify([comp('q4', [1, 2]), comp('q5', [9])]); await p.busca(); ok(/^Se recuperaron 1 comprobante\./.test(p.msg) && /1 no se guardó/.test(p.msg) && ids(w) === 'p1,q2,q5', 'Recuperar: cuenta los que sí entraron'); }
  { const w = M(), p = pantalla(w, 'jefa'); await p.abre(); p.reps[1].montoPedido = '10'; await p.lote([p.rep(2)]); ok(!hay(w).length && /monto por confirmar/.test(p.avisos.join()), 'con el monto por confirmar: no se paga en lote'); await p.uno(1, true); await p.uno(1, false); await p.lote(); await corre();
    ok(hay(w).length === 2 && /fuera: 1 trabajo/.test(p.confirma) && /Además, 1 trabajo/.test(p.confirma) && p.rep(1).paid && !p.rep(2).paid && p.rep(3).paid, 'el lote dice cuáles quedan fuera y cuáles ya tenían comprobante'); }
  if (OTRA && SRV) { const V = (w, q, o) => pantalla(w, q, Object.assign({ app: OTRA }, o));
    { const w = M(), p = V(w, 'jefa'); await p.abre(); p.lote(); p.lote(); await corre(); ok(hay(w).length === 1 && cuadra(w, p) && p.avisos.some(x => DICE.test(x)), 'página anterior, dos toques: queda un comprobante y lo dice'); }
    { const w = M(), p = V(w, 'jefa'); await p.abre(); p.uno(1, true); await corre(); p.uno(1, false); await corre(); p.uno(1, true); await corre(); ok(p.rep(1).paid === true && hay(w).length === 1, 'página anterior, quitar «pagado» y volver a ponerlo: con un comprobante'); }
    { const w = M(), p = V(w, 'jefa'); await p.abre(); p.uno(1, true); p.lote(); await corre(); ok(p.reps.every(r => r.paid) && cuadra(w, p) && bita(w) === 1, 'página anterior, uno solo y luego el lote: ninguno pagado sin comprobante, y se anota'); }
    { const w = M(), a = V(w, 'segundo'), b = V(w, 'jefa'); await a.abre(); await b.abre(); a.uno(1, true); await corre(); b.lote(); await corre(); ok(b.reps.every(r => r.paid) && cuadra(w, a, b) && bita(w) === 1 && correosBien(w, a, b), 'página anterior, otro pagó el 1 y lote de 1, 2 y 3: ninguno pagado sin comprobante, y se anota'); }
    for (const nueva of [0, 1]) { const w = M(), a = V(w, 'segundo'); let b = V(w, 'jefa'); await a.abre(); await b.abre(); b.red = false; b.lote(); await corre(); a.uno(1, true); await corre(); b = await otra(w, b, 'jefa', nueva ? {} : { app: OTRA }); ok(hay(w).length === 2 && b.reps.every(r => r.paid) && cuadra(w, a, b) && bita(w) === 1, 'página anterior, lote sin red y otro paga el 1; se abre ' + (nueva ? 'la nueva' : 'la misma') + ': ninguno pagado sin comprobante'); }
    { const w = M(), p = V(w, 'jefa', { reps: REPS([1, 1, 2]) }); await p.abre(); p.lote(); await corre(); ok(cuadra(w, p) && hay(w).length === 1 && correosBien(w, p), 'página anterior, el mismo número dos veces: queda con su comprobante'); } }
  console.log(bien + ' bien'); process.exit(fallo);
})().catch(e => { console.log('::error::' + e.stack); process.exit(1); });
