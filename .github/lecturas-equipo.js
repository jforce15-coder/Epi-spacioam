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
const adv = (id, q) => ({ id, vendorEmail: q + '@prueba.test', vendorName: q, monto: 50, cuotas: 2, status: 'activo', pausas: [], firma: 'https://a.test/f', dpiNumber: 'd', contractText: 'c' });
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
  ok(q === 'ana' ? con(a, 'a1') && a[0].firma === 'https://a.test/f' : q === 'eva' ? con(a, 'a2') : q === 'segundo' ? con(a, 'a1,a2') && a.every(x => x.monto === 50 && !x.firma && !x.dpiNumber && !x.contractText) : !a.length, quien + ': adelantos');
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
  let w = M(), r = guarda(w, 'ana', 'adelantos', [Object.assign(adv('a1', 'ana'), { firma: 'https://a.test/nueva' }), Object.assign(adv('a3', 'ana'), { status: 'pendiente', cobroSemanal: 25 }), Object.assign(adv('a4', 'eva'), { status: 'pendiente', cobroSemanal: 25 })]); ok(r.ok && con(val(w, 'adelantos'), 'a1,a2,a3') && igual(val(w, 'adelantos').slice(0, 2), [adv('a1', 'ana'), adv('a2', 'eva')]) && val(w, 'adelantos')[2].status === 'pendiente', 'adelantos, equipo: entra lo suyo y lo de los demás queda');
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

/* 3. Una pantalla que no conocía toda la lista no la reemplaza, y si algo no queda, la respuesta lo dice */
const n4 = () => ['n1', 'n2', 'n3', 'n4'].map((id, i) => ({ id, monto: i + 1 })), s2 = () => ['s1', 's2'].map(id => ({ id, estado: 'nueva', email: id + '@prueba.test', cuenta: '1', createdAt: 1 }));
const con4 = () => { const w = M(); w.cfg.find(f => f[0] === 'nomAjustes')[1] = JSON.stringify(n4()); w.cfg.find(f => f[0] === 'regSol')[1] = JSON.stringify(s2()); return w; };
prueba('ajustes', () => {
  for (const [nombre, archivo] of PAGINAS) {   // la pantalla abrió antes de entrar, no recibió la lista y agrega uno
    const src = fs.readFileSync(archivo, 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); return i < 0 ? '' : src.slice(i, src.indexOf(fin, i) + fin.length); }, w = con4(), pide = [];
    const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, VENDORS_NO: '', V_FUERA: '', console: { error() {} }, ls_set() {}, alert() {}, apiCall: (action, p) => { const j = w.pide('jefa', Object.assign({ action }, copia(p))); pide.push(j); return { then: f => f(j.data) }; } });
    vm.runInContext(corta('var PARTE_VIO', ';\n') + corta('function parte_vio(', '\n}\n') + corta('async function saveConfigItem(', '\n}\n') + corta('async function parte_guardar(', '\n}\n') + 'this.f = typeof parte_guardar === "function" ? (k, l) => parte_guardar(k, l, () => {}) : saveConfigItem;', cx);
    cx.f('nomAjustes', [{ id: 'n5', monto: 9 }]); cx.f('regSol', []);
    ok(pide.length === 2 && con(val(w, 'nomAjustes'), 'n5,n1,n2,n3,n4') && igual(val(w, 'regSol'), s2()), nombre + ': agregar un ajuste sin haber recibido los demás los conserva, y una lista vacía de solicitudes también');
  }
  let w = con4(), r = guarda(w, 'jefa', 'nomAjustes', n4().slice(1), { vio: ['n1', 'n2', 'n3', 'n4'] }); ok(r.ok && con(val(w, 'nomAjustes'), 'n2,n3,n4') && w.hojas.Config_historial.some(f => f[1] === 'nomAjustes' && /n1/.test(f[4])), 'ajustes: quitar uno que la pantalla sí recibió, y queda copia de la lista anterior');
  w = con4(); r = guarda(w, 'jefa', 'nomAjustes', [n4()[1]], { vio: ['n1', 'n2'] }); ok(con(val(w, 'nomAjustes'), 'n2,n3,n4') && con(r.data.conservados, 'n3,n4'), 'ajustes: lo que esa pantalla no recibió se conserva y se le devuelve');
  w = con4(); r = guarda(w, 'jefa', 'nomAjustes', n4().slice(1)); ok(con(val(w, 'nomAjustes'), 'n2,n3,n4,n1'), 'ajustes: sin decir qué recibió no se quita nada');
  w = con4(); guarda(w, 'jefa', 'nomAjustes', n4().map(a => Object.assign(a, { aplicado: true, aplicadoEn: 'k' }))); guarda(w, 'jefa', 'nomAjustes', n4()); ok(val(w, 'nomAjustes').every(a => a.aplicado && a.aplicadoEn === 'k'), 'ajustes: uno ya aplicado no vuelve a quedar pendiente con una lista anterior');
  w = con4(); guarda(w, 'jefa', 'regSol', s2().map(x => (x.id === 's1' ? Object.assign(x, { estado: 'creada' }) : x)), { vio: ['s1', 's2'] }); guarda(w, 'jefa', 'regSol', s2()); ok(val(w, 'regSol')[0].estado === 'creada', 'solicitudes: una resuelta no vuelve a quedar nueva');
  w = con4(); w.cfg.find(f => f[0] === 'nomAjustes')[1] = '[{"id":"n1"'; r = guarda(w, 'jefa', 'nomAjustes', []); ok(!r.ok && w.cfg.find(f => f[0] === 'nomAjustes')[1] === '[{"id":"n1"', 'ajustes: si la lista guardada no se puede leer, no se guarda encima');
});
prueba('quitar pagos', () => {
  const pg = (w, q, lista, mas) => w.pide(q, Object.assign({ action: 'guardarPagos', lista }, mas)), todos = w => ['pagos', 'pagos_2'].reduce((a, k) => a.concat(val(w, k) || []), []);
  const S = o => { const w = M(o), l = val(w, 'pagos'); l[0].soporte = { url: 'https://x.test/a' }; w.cfg.find(f => f[0] === 'pagos')[1] = JSON.stringify(l); return w; };
  for (const q of ['ana', 'eva', 'segundo']) { const w = S(), antes = JSON.stringify(todos(w)), r = pg(w, q, [], { borrar: ['p1', 'p2', 'p3', 'p4'], quitarSoporte: ['p1'] }); ok(r.ok && JSON.stringify(todos(w)) === antes && r.data.guardado === false && r.data.descartados.includes('p1'), 'pagos, ' + q + ': no quita comprobantes ni soportes, y la respuesta lo dice'); }
  let w = S(), r = pg(w, 'jefa', todos(w).filter(p => p.id !== 'p2').map(p => { p = copia(p); delete p.soporte; return p; }), { borrar: ['p2'], quitarSoporte: ['p1'] }); ok(r.ok && todos(w).length === 3 && !todos(w).some(p => p.soporte), 'pagos, administrador principal: quita, como siempre');
  for (const e of ['', '1', '0']) { w = S({ props: { SESION_EXIGIR: e } }); const antes = JSON.stringify(w.cfg); r = pg(w, '', [pago('p7', ['ana'])], { borrar: ['p1'] }); ok(!r.ok && r.error === 'session' && JSON.stringify(w.cfg) === antes, 'pagos: sin sesión no se guardan (SESION_EXIGIR «' + e + '»)'); }
  w = M(); r = pg(w, 'segundo', pagosDe(lee(w, 'segundo')).concat(pago('p5', ['ana']))); ok(r.data.guardado === true && !r.data.descartados, 'pagos, administrador secundario: pagar dice «guardado»');
  w = M(); r = pg(w, 'segundo', pagosDe(lee(w, 'segundo')).map(p => Object.assign(p, { totalNeto: 1 }))); ok(r.data.guardado === false && r.data.descartados.length === 3, 'pagos, administrador secundario: cambiar uno guardado no queda, y la respuesta lo dice');
});
prueba('notificaciones y bitácora', () => {
  for (const q of ['', 'ana', 'eva', 'segundo']) { const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, q, 'notifprefs', {}); ok(!r.ok && JSON.stringify(w.cfg) === antes, 'notificaciones, ' + (q || 'sin sesión') + ': no se cambian'); }
  let w = M(); ok(guarda(w, 'jefa', 'notifprefs', { a: 1 }).ok && val(w, 'notifprefs').a === 1 && guarda(w, '', 'notifprefs', { a: 2 }, { robot: ROBOT }).ok && val(w, 'notifprefs').a === 2, 'notificaciones: las cambian el administrador principal y el robot');
  for (const q of ['', 'ana', 'eva', 'segundo']) { const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, q, 'pagos_anulados', [{ id: 'p1' }]); ok(!r.ok && JSON.stringify(w.cfg) === antes, 'comprobantes anulados, ' + (q || 'sin sesión') + ': no se cambian'); }
  for (const m of [{}, { robot: ROBOT }]) { const w = M(), r = guarda(w, m.robot ? '' : 'jefa', 'pagos_anulados', [{ id: 'zz' }], m); ok(r.ok && val(w, 'pagos_anulados')[0].id === 'zz', 'comprobantes anulados: los cambia ' + (m.robot ? 'el robot' : 'el administrador principal')); }
  w = M(); w.cx.bitLog_('correo', 'Ruta del 2026-12-01 enviada a avisos.ana@prueba.test — Externo y EVA; Analía no', 'app · Segundo', { x: 'Ana' });
  for (const q of ['', 'ana', 'eva']) ok(!w.pide(q, { action: 'getBitacora' }).ok, 'bitácora, ' + (q || 'sin sesión') + ': no se lee');
  let e = w.pide('jefa', { action: 'getBitacora' }).data.eventos[0]; ok(/avisos\.ana@prueba\.test — Externo/.test(e.detalle) && /Segundo/.test(e.usuario), 'bitácora, administrador principal: entera');
  e = w.pide('segundo', { action: 'getBitacora' }).data.eventos[0]; ok(e.detalle === 'Ruta del 2026-12-01 enviada a una persona — una persona y una persona; Analía no' && e.usuario === 'app · una persona' && !e.extra, 'bitácora, administrador secundario: sin nombres ni correos');
  w = M(); const r = guarda(w, 'jefa', 'adelantos', [adv('a1', 'ana')]); ok(!r.ok && !/eva/i.test(r.error) && !/eva/i.test(JSON.stringify(w.hojas.Bitacora)), 'adelantos: el aviso de lo que se detuvo no lleva nombres');
});
prueba('principal con listas recortadas', () => {
  const w = M(), corta = lee(w, 'segundo'), antes = copia(val(w, 'adelantos')), todos = () => ['pagos', 'pagos_2', 'pagos_3'].reduce((a, k) => a.concat(val(w, k) || []), []), pagosAntes = copia(todos());
  let r = guarda(w, 'jefa', 'adelantos', corta.adelantos.map(a => (a.id === 'a1' ? Object.assign({}, a, { monto: 70 }) : a)).concat({ id: 'a9', _r: 1, vendorEmail: 'ana@prueba.test', monto: 5 }));
  ok(r.ok && igual(val(w, 'adelantos').map(a => JSON.stringify(Object.keys(a).sort().map(k => [k, a[k]]))), antes.map(a => { const b = Object.assign({}, a, a.id === 'a1' ? { monto: 70 } : {}); return JSON.stringify(Object.keys(b).sort().map(k => [k, b[k]])); })), 'adelantos: queda su cambio, y firma, DPI y contrato siguen');
  const l = pagosDe(lee(w, 'ana')).map(p => Object.assign(p, { _r: 1, totalNeto: 1, tecnicos: p.tecnicos.slice(0, 1) })); ok(l.length > 0, 'hay comprobantes recortados');
  r = w.pide('jefa', { action: 'guardarPagos', lista: l.concat({ id: 'p9', _r: 1, tecnicos: [] }) }); ok(r.ok && igual(todos().map(p => JSON.stringify(p)).sort(), pagosAntes.map(p => JSON.stringify(p)).sort()), 'pagos: uno recortado no reemplaza al completo ni entra como nuevo');
});
prueba('adelanto propio', () => {
  const doc = { id: 'd1', estado: 'enviado', url: 'https://docs.test/d1' }, pon = (w, l) => { w.cfg.find(f => f[0] === 'adelantos')[1] = JSON.stringify(l); return w; }, A = mas => Object.assign(adv('a1', 'ana'), mas), uno = w => val(w, 'adelantos')[0];
  const pide = Object.assign(A({ id: 'a7', status: 'por_firmar', docs: doc, monto: 100, cuotas: 3, cobroSemanal: 34, fechaInicio: '2026-12-01', createdAt: 5 }));
  let w = pon(M(), []), r = guarda(w, 'ana', 'adelantos', [pide]); ok(r.data.saved === true && igual(Object.entries(uno(w)).sort(), Object.entries(pide).sort()), 'adelanto propio: pedirlo queda tal cual');
  for (const mas of [{ status: 'activo' }, { status: 'por_depositar' }, { status: 'pagado' }, { cobroSemanal: 1 }, { modo: 'quincenal' }, { frozenDebited: 100 }, { ajustes: [1] }, { docs: Object.assign({}, doc, { estado: 'firmado' }) }]) { w = pon(M(), []); r = guarda(w, 'ana', 'adelantos', [Object.assign(copia(pide), mas)]); ok(r.data.saved === false && !val(w, 'adelantos').length && r.data.descartados.join() === 'a7', 'adelanto propio nuevo: ' + JSON.stringify(mas) + ' no queda, y la respuesta lo dice'); }
  for (const st of ['activo', 'por_firmar', 'por_depositar', 'pendiente', 'pendiente_tecnico']) for (const mas of [{ status: 'pagado' }, { status: 'activo', docs: Object.assign({}, doc, { id: 'otro' }) }, { monto: 1 }, { cuotas: 99 }, { pausas: ['2026-12-01'] }]) { const a = A({ status: st, docs: doc }); if (a.status === mas.status && !mas.docs) continue; w = pon(M(), [a]); r = guarda(w, 'ana', 'adelantos', [Object.assign(copia(a), mas)]); ok(r.data.saved === false && igual(uno(w), a) && r.data.vivos[0].monto === 50, 'adelanto propio ' + st + ': ' + Object.keys(mas) + ' = ' + (mas.status || '…') + ' no cambia'); }
  w = pon(M(), [A({ status: 'pendiente_tecnico' })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: doc, dpiNumber: 'n', contractText: 'k' })]); ok(r.data.saved === true && uno(w).status === 'por_firmar' && uno(w).dpiNumber === 'n', 'adelanto propio: completar el que inició el administrador');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_depositar', firmadoEn: 9, docs: Object.assign({}, doc, { estado: 'firmado', certificado: 'c' }) })]); ok(r.data.saved === true && uno(w).status === 'por_depositar' && uno(w).docs.certificado === 'c' && uno(w).firmadoEn === 9, 'adelanto propio: firmado pasa a «por depositar»');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: Object.assign({}, doc, { correo: false, correoError: 'cupo' }) })]); ok(r.data.saved === true && uno(w).docs.correoError === 'cupo', 'adelanto propio: queda anotado si el correo de firma no salió');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: Object.assign({}, doc, { faltaFirma: true }) })]); ok(r.data.saved === true && uno(w).docs.faltaFirma === true && uno(w).status === 'por_firmar', 'adelanto propio: queda anotado que falta la firma, y sigue por firmar');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_depositar', firmadoEn: 9, docs: { faltaFirma: false, certificado: 'c', revisadoEn: 5, url: doc.url, id: 'd1', estado: 'firmado' } })]); ok(r.data.saved === true && !r.data.descartados && uno(w).status === 'por_depositar', 'adelanto propio: con los mismos datos en otro orden, la respuesta dice que quedó y sale el aviso');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: { faltaFirma: true, certificado: '', revisadoEn: 5, url: 'https://otra.test', id: 'd1', estado: 'enviado' } })]); ok(r.data.saved === false && uno(w).docs.url === doc.url, 'adelanto propio: y si algo de verdad cambió, lo dice');
  { const src = fs.readFileSync(PAGINAS[0][1], 'utf8'), i = src.indexOf('function adv_quedo('), cx = vm.createContext({ V_FUERA: '', alert: () => { cx.av++; }, av: 0 }); vm.runInContext(src.slice(i, src.indexOf('\n}\n', i) + 3), cx);
    const a = { id: 1, status: 'por_firmar' }, b = { id: 2 }, c = { id: 3 }, viva = { id: 1, status: 'activo' }, usa = (r, l, antes, o) => { let e = antes; cx.av = 0; const q = cx.adv_quedo(r, l, antes, x => { e = typeof x === 'function' ? x(e) : x; }, o); return [q, e, cx.av]; };
    ok(igual(usa({ descartados: ['1'], vivos: [viva] }, [c, a, b], [a, b], { confirmar: true }), [true, [c, viva, b], 0]) && igual(usa({ descartados: ['3'], vivos: [] }, [c, a, b], [a, b], { confirmar: true }), [false, [a, b], 0]) && usa({ descartados: ['1'], vivos: [viva] }, [Object.assign({}, a, { monto: 9 }), b], [a, b])[2] === 1 && usa(true, [a], [a])[0] === true && usa(false, [a], [a])[0] === false, 'la pantalla: lo que cambió en otra se pone al día; solo falla si no quedó lo que esta persona cambió'); }
  w = M(); r = guarda(w, 'ana', 'adelantos', [], { borrar: ['a1'] }); ok(r.data.saved === false && val(w, 'adelantos').length === 2, 'adelanto propio: no se borra desde su pantalla');
  w = M(); r = guarda(w, 'segundo', 'nomAjustes', []); ok(r.data.saved === true, 'nada que cambiar: dice «guardado»'); r = guarda(w, 'segundo', 'nomAjustes', [{ id: 'x' }]); ok(r.data.saved === false, 'ajustes, administrador secundario: la respuesta no dice «guardado»');
  w = M(); r = w.guarda('ana', w.lista().map(v => (v.id === 'v3' ? Object.assign(v, { phone: '1' }) : v))); ok(r.data.saved === true, 'equipo: cambiar el teléfono propio dice «guardado»');
  w = M(); r = w.guarda('ana', w.lista().map(v => (v.id === 'v5' ? Object.assign(v, { tarifaLimpieza: 1 }) : v))); ok(r.data.saved === false && r.data.descartados.includes('v5'), 'equipo: cambiar lo de otra persona no dice «guardado»');
});

/* 4. El login de la app y los correos */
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
  w = correo(); r = av(w, 'segundo', ['ana@prueba.test'].concat(Array.from({ length: 70 }, (_, i) => 'x' + i + '@otro.test')), 'programacion'); ok(r.data.sent === 1 && r.data.recortados === 11 && /faltaron 11/.test(r.data.motivo) && w.hojas.Bitacora.some(f => /pasan de 60/.test(f.join())), 'avisos: si son demasiados destinatarios, dice cuántos faltaron');
  w = correo(); r = w.pide('', { action: 'notify', robot: ROBOT, to: 'proveedor@otro.test', subject: 'S', body: 'B' }); ok(r.ok && a(w) === 'proveedor@otro.test' && w.van[0].s === 'S', 'avisos: la vía del robot sigue igual');
  w = correo(); w.cx.notify({ to: ['proveedor@otro.test'], type: 'ausencia', data: {} }); ok(w.van.length === 1, 'avisos: los automáticos del servidor siguen igual');
  /* Todo aviso que manda la página está en la lista, y en la anterior también. */
  for (const [nombre, archivo] of PAGINAS) { const t = new Set(); fs.readFileSync(archivo, 'utf8').replace(/notifyTemplate\([^;]*?["']([a-z]+[A-Z][A-Za-z]+|programacion|ausencia)["']\s*,\s*\{/g, (x, y) => { t.add(y); }); const no = [...t].filter(x => !w.cx.EPI_AVISOS_.test(x)); ok(t.size > 8 && !no.length, nombre + ': sus ' + t.size + ' avisos están en la lista' + (no.length ? ' · faltan ' + no : '')); }
});

/* 5. Lo que queda en el dispositivo */
prueba('copias', () => {
  const src = fs.readFileSync(PAGINAS[0][1], 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); if (i < 0) throw new Error('falta ' + m); return src.slice(i, src.indexOf(fin, i) + fin.length); };
  const abre = salir => { const m = { 'sam_c:v': JSON.stringify(equipo()), 'sam_c:regsol': '[1]', 'sam_c:nomaj': '[1]', sam_adelantos: '[1]', 'sam_ruta:v1': '{}', 'epi:mailLog': '[1]', sam_pagos: JSON.stringify([pago('p1', ['ana']), pago('p3', ['eva'], { nomina: {} })]) };
    const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, localStorage: new Proxy({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }, { ownKeys: () => Object.keys(m).concat('getItem', 'setItem', 'removeItem'), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) });
    vm.runInContext('var PG_SEEN_MAX = 0;' + corta('var V_COPIA=', ';\n') + corta('var RutaDia=', '\n};\n') + ['v_copia', 'limpiarCopias', 'pg_guardarLocal', 'pg_load'].map(f => corta('function ' + f + '(', '\n}\n')).join('') + 'this.V = V_COPIA; limpiarCopias(' + salir + ');', cx); m.V = cx.V; return m; };
  let m = abre(false); ok(JSON.parse(m['sam_c:v']).every(v => Object.keys(v).every(k => LARGA.includes(k))) && !m['sam_c:regsol'] && !m['sam_c:nomaj'] && !m.sam_adelantos && m['sam_ruta:v1'] && JSON.parse(m.sam_pagos).length === 2, 'al abrir: la copia del equipo queda en lo general y se quitan las demás');
  ok(igual([...m.V], [...M().cx.EPI_FICHA_TODOS_]), 'la página y el servidor tienen la misma lista de campos generales');
  m = abre(true); ok(!m['sam_c:v'] && !m['epi:mailLog'] && !m['sam_ruta:v1'] && con(JSON.parse(m.sam_pagos), 'p1'), 'al salir: no queda el equipo ni su ruta de hoy; solo los pagos que faltan por subir');
});
console.log(bien + ' bien'); process.exit(fallo);
