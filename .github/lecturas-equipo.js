/* Qué recibe cada papel al leer, y que guardar lo recibido no borre lo que no se recibió (apps-script/lecturas.js). Con los
   mismos dobles de permisos-equipo.js: carga TODO el Apps Script, entra por route() y no toca la red.
   node .github/lecturas-equipo.js [carpeta] [app.jsx de otra versión] */
const fs = require('fs'), vm = require('vm');
const { mundo, EQUIPO, ROBOT, PAGINAS } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const prueba = (m, f) => { try { f(); } catch (e) { fallo = 1; console.log('::error::' + m + ': ' + e.message); } };
const copia = x => JSON.parse(JSON.stringify(x)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), con = (a, x) => a.map(v => v.id).join() === x;

const LARGA = ['id', 'name', 'primerNombre', 'primerApellido', 'empresa', 'tipo', 'categoria', 'email', 'foto', 'active', 'isAdmin', 'adminPrincipal', 'isSupervisor', 'puedeVisitas', 'puedeProfunda', 'galeriaFotos', 'zonas', 'zonasPref', 'zonasTop', 'maxDia', 'descansos', 'avisoDias', 'notifSetupDone'];
const ANOTA = 'campoDeMas';   // un campo que la lista de lecturas.js no conoce: no debe salir
const equipo = () => EQUIPO().map(v => Object.assign(v, { notifEmail: 'avisos.' + v.email, prevEmails: v.prevEmails || ['antes.' + v.email], phone: v.phone || '9', planilla: true, salarioBase: 100, nota: 'n', [ANOTA]: 'x' }));
const pago = (id, quien, mas) => Object.assign({ id, folio: 'F-' + id, tipo: 'lote', fecha: '2026-12-01', totalBruto: 30 * quien.length, totalDescuento: 0, totalNeto: 30 * quien.length, tecnicos: quien.map(q => ({ vendorEmail: q + '@prueba.test', vendorName: q, subtotal: 30, adelanto: 0, neto: 30 })) }, mas);
const adv = (id, q) => ({ id, vendorEmail: q + '@prueba.test', vendorName: q, monto: 50, cuotas: 2, status: 'activo', pausas: [], firma: 'f', dpiNumber: 'd', contractText: 'c' });
const datos = () => [
  ['vendors', JSON.stringify(equipo().slice(0, 3))], ['vendors_2', JSON.stringify(equipo().slice(3))], ['vendors_n', '2'], ['company', '{}'], ['props', '[]'], ['hubTareas', '[]'],
  ['pagos', JSON.stringify([pago('p1', ['ana', 'eva']), pago('p2', ['ext'])])], ['pagos_2', JSON.stringify([pago('p3', ['eva'], { tipo: 'nomina', nomina: { a: 1 }, nomKey: 'k-eva' }), pago('p4', ['segundo'], { tipo: 'nomina', nomina: { a: 1 }, nomKey: 'k-seg' })])], ['pagos_n', '2'],
  ['pagos_anulados', JSON.stringify([pago('p9', ['ana'])])], ['adelantos', JSON.stringify([adv('a1', 'ana'), adv('a2', 'eva')])],
  ['regSol', JSON.stringify([{ id: 's1', estado: 'nueva', perfil: 'x', createdAt: 1, email: 'n1@prueba.test', cuenta: '1' }])], ['nomAjustes', JSON.stringify([{ id: 'n1', monto: 5 }])], ['notifprefs', JSON.stringify({ ausencia: { extra: 'fuera@prueba.test, otra@prueba.test' } })], ['claveNueva', '"x"']];
const M = o => mundo(Object.assign({ cfg: datos() }, o));
const lee = (w, q, mas) => { const r = w.pide(q === 'robot' ? '' : q, Object.assign({ action: 'getConfig' }, q === 'robot' ? { robot: ROBOT } : {}, mas)); if (!r.ok) throw new Error(q + ' no lee: ' + r.error); return r.data; };
const pagosDe = c => Object.keys(c).filter(k => /^pagos(_\d+)?$/.test(k)).reduce((a, k) => a.concat(c[k]), []);
const val = (w, k) => { const f = w.cfg.find(x => x[0] === k); return f && JSON.parse(f[1]); };
const vendorsDe = c => c.vendors.concat(c.vendors_2 && c.vendors.length < 7 ? c.vendors_2 : []);

/* 1. Qué llega a cada papel */
for (const slim of [undefined, 1]) for (const q of ['jefa', 'robot']) prueba(q, () => { const c = lee(M(), q, { slim }); ok(igual(vendorsDe(c), equipo()) && pagosDe(c).length === 4 && c.adelantos.length === 2 && c.regSol[0].cuenta === '1' && c.nomAjustes.length === 1 && !vendorsDe(c).some(v => v._r), q + (slim ? ' (ligera)' : '') + ': recibe todo, como siempre'); });
const SOBRE = { '': [], nadie: [], otraapp: [], ana: [], ext: [], eva: ['prevEmails'], segundo: ['prevEmails', 'phone', 'telefono', 'notifEmail', 'tarifaLimpieza'] }, PROPIA = { ana: 'v3', ext: 'v5', eva: 'v4', segundo: 'v2' };
for (const q of Object.keys(SOBRE)) for (const slim of [undefined, 1]) prueba(q || 'sin sesión', () => {
  const w = M(); lee(w, 'jefa', { slim });   // la caché queda llena con la lista completa
  const c = lee(w, q, { slim }), l = vendorsDe(c), permitido = LARGA.concat(SOBRE[q], 'planilla', 'salarioBase', '_r'), quien = (q || 'sin sesión') + (slim ? ' (ligera)' : '');
  ok(l.length === 7 && l.filter(v => v.id !== PROPIA[q]).every(v => v._r && v.planilla === false && v.salarioBase === 0 && v.email && Object.keys(v).every(k => permitido.includes(k))), quien + ': de los demás, solo lo general');
  if (PROPIA[q]) ok(igual(l.find(v => v.id === PROPIA[q]), equipo().find(v => v.id === PROPIA[q])), quien + ': su ficha, completa');
  ok(!('claveNueva' in c) && !('nomAjustes' in c) && 'props' in c && 'hubTareas' in c && 'company' in c, quien + ': una clave que no está en la lista no llega');
  const p = pagosDe(c).map(x => x.id + ':' + x.tecnicos.length + ':' + x.totalNeto).join();
  ok(p === { ana: 'p1:1:30', ext: 'p2:1:30', eva: 'p1:1:30,p3:1:30', segundo: 'p1:2:60,p2:1:30,p4:1:30' }[q] || (!p && !PROPIA[q]), quien + ': sus comprobantes (' + (p || 'ninguno') + ')');
  const a = c.adelantos || [];
  ok(q === 'ana' ? con(a, 'a1') && a[0].firma === 'f' : q === 'eva' ? con(a, 'a2') : q === 'segundo' ? con(a, 'a1,a2') && a.every(x => x.monto === 50 && !x.firma && !x.dpiNumber && !x.contractText) : !a.length, quien + ': adelantos');
  ok(q === 'segundo' ? igual(Object.keys(c.regSol[0]).sort(), ['createdAt', 'estado', 'id', 'perfil']) : !('regSol' in c), quien + ': solicitudes');
});
prueba('correo anterior', () => { const w = M(); w.login['vieja@prueba.test'] = Object.assign({}, w.login['nadie@prueba.test'], { user_id: 'UV', email: 'vieja@prueba.test' }); const v = vendorsDe(lee(w, 'vieja')).find(x => x.id === 'v3'); ok(v._r && v.phone === '3' && igual(v.prevEmails, ['vieja@prueba.test']) && !('nota' in v), 'con un correo anterior: la pantalla la reconoce, sin la ficha completa'); });
prueba('celda', () => { const w = M(); w.cfg.find(f => f[0] === 'vendors_2')[1] = '[{"id":"v4","nota":"cort'; const t = JSON.stringify(lee(w, 'ana')); ok(!/cort/.test(t), 'una celda que no se pudo leer no viaja como texto'); });
prueba('exigir', () => { const w = M({ props: { SESION_EXIGIR: '1' } }); const r = w.pide('', { action: 'getConfig' }); ok(!r.ok && r.error === 'session' && lee(w, 'ana').vendors, 'con la sesión obligatoria, sin sesión no se lee nada'); });

/* 2. Guardar lo recibido no borra lo que no se recibió */
prueba('vendors de vuelta', () => {
  for (const q of ['segundo', 'ana', 'eva']) { const w = M(), l = vendorsDe(lee(w, q)); w.guarda(q, l.map(v => (v.id === PROPIA[q] ? Object.assign({}, v, { phone: '77' }) : v))); ok(igual(w.lista(), equipo().map(v => (v.id === PROPIA[q] ? Object.assign(v, { phone: '77' }) : v))), q + ' guarda su lista recortada: cambia lo suyo y nada se pierde'); }
  const w = M(), corta = vendorsDe(lee(w, 'segundo')).map(v => (v.id === 'v3' ? Object.assign(v, { avisoDias: 3 }) : v)), r = w.guarda('jefa', corta), a = w.ficha('v3');
  ok(r.ok && a.avisoDias === 3 && a.salarioBase === 100 && a.planilla === true && a.nota === 'n' && !w.lista().some(v => '_r' in v) && w.lista().every(v => v.nota === 'n'), 'el administrador principal con una lista recortada: queda su cambio y se conserva lo demás');
});
const guarda = (w, q, key, value, mas) => w.pide(q, Object.assign({ action: 'saveConfig', key, value }, mas));
prueba('adelantos', () => {
  let w = M(), r = guarda(w, 'ana', 'adelantos', [Object.assign(adv('a1', 'ana'), { firma: 'nueva' }), adv('a3', 'ana'), adv('a4', 'eva')]); ok(r.ok && con(val(w, 'adelantos'), 'a1,a2,a3') && val(w, 'adelantos')[0].firma === 'nueva' && igual(val(w, 'adelantos')[1], adv('a2', 'eva')), 'adelantos, equipo: entra lo suyo y lo de los demás queda');
  w = M(); r = guarda(w, 'segundo', 'adelantos', lee(w, 'segundo').adelantos.map(a => Object.assign(a, { monto: 1 })), { borrar: ['a1'] }); ok(r.ok && igual(val(w, 'adelantos'), [adv('a1', 'ana'), adv('a2', 'eva')]), 'adelantos, administrador secundario: guardar lo recibido no borra ni cambia nada');
  w = M(); r = guarda(w, '', 'adelantos', []); ok(!r.ok && val(w, 'adelantos').length === 2, 'adelantos: sin sesión no se guardan');
  w = M(); r = guarda(w, 'jefa', 'adelantos', [adv('a1', 'ana'), Object.assign(adv('a2', 'eva'), { monto: 70 })]); ok(r.ok && val(w, 'adelantos')[1].monto === 70, 'adelantos, administrador principal: igual que siempre');
});
prueba('solicitudes', () => {
  const s = { id: 's2', estado: 'aprobada', email: 'n2@prueba.test', primerNombre: 'Nueva', nota: 'z'.repeat(5000), otro: 'x' };
  for (const q of ['', 'ana', 'segundo']) { const w = M(), r = guarda(w, q, 'regSol', [s]), l = val(w, 'regSol'); ok(r.ok && con(l, 's2,s1') && l[0].estado === 'nueva' && l[0].nota.length === 1500 && !('otro' in l[0]) && l[1].cuenta === '1', 'solicitudes, ' + (q || 'formulario público') + ': agrega la suya y conserva las que había'); }
  let w = M(); guarda(w, 'segundo', 'regSol', lee(w, 'segundo').regSol || []); ok(val(w, 'regSol')[0].cuenta === '1', 'solicitudes, administrador secundario: guardar lo recibido no borra datos');
  w = M(); guarda(w, '', 'regSol', [Object.assign({}, s, { email: 'N1@prueba.test' })]); ok(con(val(w, 'regSol'), 's1'), 'solicitudes: el mismo correo no entra dos veces');
  w = M(); guarda(w, 'segundo', 'nomAjustes', []); ok(val(w, 'nomAjustes').length === 1, 'ajustes de planilla: los guarda el administrador principal');
});
prueba('pagos', () => {
  const pg = (w, q, lista, mas) => w.pide(q, Object.assign({ action: 'guardarPagos', lista }, mas)), todos = w => ['pagos', 'pagos_2'].reduce((a, k) => a.concat(val(w, k) || []), []), orig = todos(M());
  const guardado = (w, id) => todos(w).find(p => p.id === id);
  for (const q of ['ana', 'segundo']) { const w = M(), r = pg(w, q, pagosDe(lee(w, q)).concat(pago('p5', ['ana']))); ok(r.ok && todos(w).length === 5 && orig.every(p => igual(guardado(w, p.id), p)) && guardado(w, 'p5'), 'pagos, ' + q + ': entra el nuevo y los guardados quedan iguales');
    const ve = pagosDe(lee(M(), q)).map(p => p.id); ok(r.data.recuperados.every(p => ve.includes(p.id)) && !(w.hojas.Bitacora || []).some(f => /se conservaron/.test(f[2])), 'pagos, ' + q + ': la respuesta trae solo lo que puede ver'); }
  { const w = M(); pg(w, 'segundo', [pago('p6', ['segundo'], { nomina: {}, nomKey: 'k-otra' })]); ok(todos(w).length === 4, 'pagos, administrador secundario: la planilla no se genera desde su pantalla'); }
  let w = M(), r = pg(w, 'jefa', orig.map(p => (p.id === 'p2' ? Object.assign(copia(p), { nota: 'ok' }) : p))); ok(r.ok && guardado(w, 'p2').nota === 'ok', 'pagos, administrador principal: cambia uno guardado, como siempre');
  w = M(); r = pg(w, 'jefa', [pago('otro', ['eva'], { nomKey: 'k-eva', totalNeto: 1 })]); ok(r.ok && guardado(w, 'p3') && !guardado(w, 'otro') && todos(w).length === 4, 'pagos: una planilla generada otra vez no cambia la que ya está');
});

/* 3. El login de la app y los correos */
prueba('loginEpi', () => { const w = M(); w.cx.epiClaveVendorOk_ = () => true; const r = w.pide('', { action: 'loginEpi', email: 'ana@prueba.test', clave: 'x' }), v = r.data && r.data.vendor; ok(v && v.id === 'v3' && Object.keys(v).every(k => LARGA.includes(k)), 'loginEpi: solo lo general de la ficha'); });
prueba('avisos', () => {
  const correo = (o) => { const w = M(o); w.van = []; w.cx.GmailApp = { sendEmail: (a, s, t, x) => { w.van.push({ a, s, html: x.htmlBody }); } }; return w; }, av = (w, q, to, type, data, mas) => w.pide(q, Object.assign({ action: 'notify', to, type, data: data || {} }, mas)), a = w => w.van.map(x => x.a).join();
  let w = correo(), r = av(w, 'segundo', ['ana@prueba.test', 'avisos.eva@prueba.test', 'desconocido@otro.test', 'baja@prueba.test', 'ANA@prueba.test'], 'programacion'); ok(r.ok && a(w) === 'ana@prueba.test,avisos.eva@prueba.test' && r.data.sent === 2 && r.data.fuera === 2, 'avisos: solo a correos activos del equipo, una vez cada uno');
  ok(w.hojas.Bitacora.some(f => f.includes('segundo@prueba.test') && /programacion/.test(f.join())), 'avisos: queda quién lo mandó');
  w = correo(); av(w, 'ana', ['fuera@prueba.test'], 'ausencia'); ok(a(w) === 'fuera@prueba.test', 'avisos: también los correos puestos en Notificaciones');
  w = correo(); av(w, 'ana', ['eva@prueba.test'], 'intercambioSolicitud'); ok(a(w) === 'avisos.eva@prueba.test', 'avisos: el intercambio va al correo de avisos de la otra persona');
  w = correo(); r = av(w, '', ['ana@prueba.test'], 'programacion'); ok(r.ok && r.data.sent === 0 && !w.van.length, 'avisos: sin sesión no sale ninguno');
  w = correo(); w.login['nadie@prueba.test'].apps = {}; r = av(w, 'nadie', ['ana@prueba.test'], 'programacion'); ok(!r.ok && !w.van.length, 'avisos: quien no está en el equipo no manda');
  w = correo(); r = av(w, 'ana', ['eva@prueba.test'], 'inventado'); ok(!r.ok && !w.van.length, 'avisos: un aviso que la app no tiene no sale');
  w = correo(); av(w, 'segundo', ['ana@prueba.test'], 'programacion', { url: 'https://spacioam.com.otro.test/x' }, { subject: 'Otro asunto', body: 'Otro cuerpo' }); ok(w.van.length === 1 && !/otro\.test|Otro cuerpo/.test(w.van[0].html) && w.van[0].s !== 'Otro asunto', 'avisos: el texto y el botón son los de la plantilla');
  w = correo(); let n = 0; for (let i = 0; i < 205; i++) if (av(w, 'ana', ['eva@prueba.test'], 'ausencia').ok) n++; ok(n === 200 && w.van.length === 200 && av(w, 'segundo', ['ana@prueba.test'], 'programacion').ok && w.hojas.Bitacora.filter(f => /Tope de avisos/.test(f.join())).length === 1, 'avisos: tope por persona y hora, anotado una vez; los demás siguen');
  w = correo(); r = w.pide('', { action: 'notify', robot: ROBOT, to: 'proveedor@otro.test', subject: 'S', body: 'B' }); ok(r.ok && a(w) === 'proveedor@otro.test' && w.van[0].s === 'S', 'avisos: la vía del robot sigue igual');
  w = correo(); w.cx.notify({ to: ['proveedor@otro.test'], type: 'ausencia', data: {} }); ok(w.van.length === 1, 'avisos: los automáticos del servidor siguen igual');
  /* Todo aviso que manda la página está en la lista, y en la anterior también. */
  for (const [nombre, archivo] of PAGINAS) { const t = new Set(); fs.readFileSync(archivo, 'utf8').replace(/notifyTemplate\([^;]*?["']([a-z]+[A-Z][A-Za-z]+|programacion|ausencia)["']\s*,\s*\{/g, (x, y) => { t.add(y); }); const no = [...t].filter(x => !w.cx.EPI_AVISOS_.test(x)); ok(t.size > 8 && !no.length, nombre + ': sus ' + t.size + ' avisos están en la lista' + (no.length ? ' · faltan ' + no : '')); }
});

/* 4. Lo que queda en el dispositivo */
prueba('copias', () => {
  const src = fs.readFileSync(PAGINAS[0][1], 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); if (i < 0) throw new Error('falta ' + m); return src.slice(i, src.indexOf(fin, i) + fin.length); };
  const abre = salir => { const m = { 'sam_c:v': JSON.stringify(equipo()), 'sam_c:regsol': '[1]', 'sam_c:nomaj': '[1]', sam_adelantos: '[1]', 'epi:mailLog': '[1]', sam_pagos: JSON.stringify([pago('p1', ['ana']), pago('p3', ['eva'], { nomina: {} })]) };
    const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, localStorage: { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } } });
    vm.runInContext('var PG_SEEN_MAX = 0;' + corta('var V_COPIA=', ';\n') + ['v_copia', 'limpiarCopias', 'pg_guardarLocal', 'pg_load'].map(f => corta('function ' + f + '(', '\n}\n')).join('') + 'this.V = V_COPIA; limpiarCopias(' + salir + ');', cx); m.V = cx.V; return m; };
  let m = abre(false); ok(JSON.parse(m['sam_c:v']).every(v => Object.keys(v).every(k => LARGA.includes(k))) && !m['sam_c:regsol'] && !m['sam_c:nomaj'] && !m.sam_adelantos && JSON.parse(m.sam_pagos).length === 2, 'al abrir: la copia del equipo queda en lo general y se quitan las demás');
  ok(igual([...m.V], [...M().cx.EPI_FICHA_TODOS_]), 'la página y el servidor tienen la misma lista de campos generales');
  m = abre(true); ok(!m['sam_c:v'] && !m['epi:mailLog'] && con(JSON.parse(m.sam_pagos), 'p1'), 'al salir: no queda el equipo; solo los pagos que faltan por subir');
});
console.log(bien + ' bien'); process.exit(fallo);
