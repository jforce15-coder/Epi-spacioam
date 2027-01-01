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
const guarda = (w, q, key, value, mas) => w.pide(q, Object.assign({ action: 'saveConfig', key, value }, mas));
const pagosDe = c => Object.keys(c).filter(k => /^pagos(_\d+)?$/.test(k)).reduce((a, k) => a.concat(c[k]), []);
const val = (w, k) => { const f = w.cfg.find(x => x[0] === k); return f && JSON.parse(f[1]); };
const vendorsDe = c => c.vendors.concat(c.vendors_2 && c.vendors.length < 7 ? c.vendors_2 : []);

/* 1. Qué llega a cada papel */
for (const slim of [undefined, 1]) for (const q of ['jefa', 'robot']) prueba(q, () => { const c = lee(M(), q, { slim }); ok(igual(vendorsDe(c), equipo()) && pagosDe(c).length === 4 && c.adelantos.length === 2 && c.regSol[0].cuenta === '1' && c.nomAjustes.length === 1 && !vendorsDe(c).some(v => v._r), q + (slim ? ' (ligera)' : '') + ': recibe todo, como siempre'); });
const SOBRE = { nadie: [], otraapp: [], ana: [], ext: [], eva: ['prevEmails'], segundo: ['prevEmails', 'phone', 'telefono', 'notifEmail', 'tarifaLimpieza'] }, PROPIA = { ana: 'v3', ext: 'v5', eva: 'v4', segundo: 'v2' };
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
prueba('Hoy en el Hub', () => {
  const D = n => new Date(Date.now() - 216e5 + n * 864e5).toISOString().slice(0, 10), w = M(); w.login['nadie@prueba.test'].apps = { mi: 'admin_principal' };
  const pon = (k, v) => { const f = w.cfg.find(x => x[0] === k); if (f) f[1] = JSON.stringify(v); else w.cfg.push([k, JSON.stringify(v)]); };
  w.pide('', { action: 'saveConfig', key: 'schedules', robot: ROBOT, value: [[-1, 'Casa 1'], [0, 'Casa 1'], [1, 'Casa 2']].map(([n, propiedad], i) => ({ id: 's' + i, fecha: D(n), propiedad, vendorEmail: 'ana@prueba.test', vendorId: 'v3', tipo: 'Limpieza', codigoAcceso: '77' + i, nota: 'n' })) });
  pon('props', [{ id: 'p1', name: 'Casa 1', pausa: null, tarifaEspecial: 5, codigoAcceso: '9', wifi: 'w' }]); pon('reservas', [{ id: 'r1', propiedad: 'Casa 1', checkIn: D(0), checkOut: D(2), huesped: 'x' }, { propiedad: 'Casa 2', checkIn: D(5), checkOut: D(6) }]); pon('hubTareas', [{ id: 't' }]);
  pon('codigos', { __cfg: { 'casa 1': { mode: 'permanent', permCode: '1' }, 'casa 2': { mode: 'permanent', permCode: '2' } }, [D(-3)]: { 'casa 1': '5' }, [D(0)]: { 'casa 1': '6', 'casa 2': '7' }, [D(1)]: { 'casa 1': '8' } });
  for (const slim of [undefined, 1]) { const c = lee(w, 'nadie', { slim }); delete c.yo;
    ok(igual(Object.keys(c).sort(), ['codigos', 'hubTareas', 'props', 'reservas', 'schedules', 'vendors', 'vendors_2', 'vendors_n']), 'Hoy en el Hub, administrador de otra app: solo esas claves → ' + Object.keys(c));
    ok(igual(c.schedules.map(s => [s.id, s.codigoAcceso || '', 'nota' in s]), [['s1', '771', false], ['s2', '', false]]) && igual(c.codigos, { __cfg: { 'casa 1': { mode: 'permanent', permCode: '1' } }, [D(0)]: { 'casa 1': '6' } }) && igual(c.reservas, [{ propiedad: 'Casa 1', checkIn: D(0), checkOut: D(2) }]) && igual(c.props, [{ id: 'p1', name: 'Casa 1', pausa: null }]) && c.hubTareas.length === 1, 'programa desde hoy, y códigos solo de las propiedades de hoy');
    ok(c.vendors.concat(c.vendors_2).length === 7 && c.vendors.concat(c.vendors_2).every(v => Object.keys(v).every(k => ['id', 'name', 'primerNombre', 'primerApellido', 'email', 'categoria', 'active'].includes(k))), 'del equipo, quién es quién'); }
  w.pide('jefa', { action: 'saveReport', data: { id: 1, propiedad: 'Casa 1', fecha: D(-9), categoria: 'Limpieza profunda', reportadoPor: 'ana@prueba.test', total: 90, fotoAntes: ['https://x.test/1'] } }); w.pide('jefa', { action: 'saveReport', data: { id: 2, propiedad: 'Casa 1', fecha: D(-9), categoria: 'Ajuste', total: 5 } });
  for (const light of [undefined, true]) ok(igual(w.pide('nadie', { action: 'getAll', light }).data.reports, [{ id: 1, propiedad: 'Casa 1', fecha: D(-9), categoria: 'Limpieza profunda' }]) && w.pide('ana', { action: 'getAll', light }).data.reports.length === 2, 'del historial, solo cuándo fue cada limpieza profunda' + (light ? ' (ligera)' : ''));
});
prueba('correo anterior', () => { const w = M(); w.login['vieja@prueba.test'] = Object.assign({}, w.login['nadie@prueba.test'], { user_id: 'UV', email: 'vieja@prueba.test' }); const v = vendorsDe(lee(w, 'vieja')).find(x => x.id === 'v3'); ok(v._r && v.phone === '3' && igual(v.prevEmails, ['vieja@prueba.test']) && !('nota' in v), 'con un correo anterior: la pantalla la reconoce, sin la ficha completa'); });
prueba('celda', () => { const w = M(); w.cfg.find(f => f[0] === 'vendors_2')[1] = '[{"id":"v4","nota":"cort'; const t = JSON.stringify(lee(w, 'ana')); ok(!/cort/.test(t), 'una celda que no se pudo leer no viaja como texto'); });
prueba('sin sesión', () => {
  const rutas = fs.readFileSync(PAGINAS[0][1].replace(/app\.jsx$/, 'apps-script/Código.js'), 'utf8'), todas = [...new Set([...rutas.matchAll(/p\.action === "([A-Za-z]+)"/g)].map(m => m[1]))], libres = ['saveReport', 'uploadFile', 'notify', 'miPapel', 'nuevaClaveTecnico', 'loginEpi', 'loginAdminEpi', 'cambiarClaveEpi', 'cambiarPinEpi'];
  ok(todas.length > 35 && libres.every(a => todas.includes(a)), 'las acciones salen de la ruta del servidor: ' + todas.length);
  for (const e of [undefined, '0', '1']) {
    const piden = todas.filter(a => a !== 'saveConfig' && !libres.includes(a)), no = piden.filter(a => { const w = M({ props: e == null ? {} : { SESION_EXIGIR: e } }), antes = JSON.stringify(w.cfg); lee(w, 'jefa'); const r = w.pide('', { action: a, id: '1', data: {} }); return r.ok || r.error !== 'session' || r.data || JSON.stringify(w.cfg) !== antes; });
    ok(!no.length, 'sin sesión (SESION_EXIGIR ' + (e || 'sin poner') + '): ' + piden.length + ' acciones piden entrar' + (no.length ? ' → ' + no.join() : ''));
    const sueltas = ['schedules', 'props', 'codigos', 'hubTareas', 'ausencias', 'swaps', 'notifprefs', 'nomAjustes', 'vendors', 'RegSol'].filter(k => { const w = M({ props: e == null ? {} : { SESION_EXIGIR: e } }), antes = JSON.stringify(w.cfg), r = guarda(w, '', k, []); return r.ok || r.error !== 'session' || JSON.stringify(w.cfg) !== antes; });
    ok(!sueltas.length, 'sin sesión (SESION_EXIGIR ' + (e || 'sin poner') + '): la configuración no se guarda' + sueltas);
  }
  for (const [m, b] of [['una sesión que no vale', { session: 'firmada.nadie9' }], ['un robot que no es', { robot: 'otro' }]]) ok(M().pide('', Object.assign({ action: 'getConfig' }, b)).error === 'session', m + ' es como no tener sesión');
  ok(M().pide('', { action: 'getAll', robot: ROBOT }).error !== 'session' && M().pide('', { action: 'getReport', id: 'x', robot: ROBOT }).error !== 'session' && M().pide('ana', { action: 'getAll' }).error !== 'session', 'el robot del Hub y quien entró leen como siempre');
  ok(['ping', undefined, 'review.created'].every(a => M().pide('', { action: a }).error !== 'session'), 'los avisos de Hospitable y el ping siguen llegando');
});

/* 2. Guardar lo recibido no borra lo que no se recibió */
prueba('vendors de vuelta', () => {
  for (const q of ['segundo', 'ana', 'eva']) { const w = M(), l = vendorsDe(lee(w, q)); w.guarda(q, l.map(v => (v.id === PROPIA[q] ? Object.assign({}, v, { phone: '77' }) : v))); ok(igual(w.lista(), equipo().map(v => (v.id === PROPIA[q] ? Object.assign(v, { phone: '77' }) : v))), q + ' guarda su lista recortada: cambia lo suyo y nada se pierde'); }
  const w = M(), corta = vendorsDe(lee(w, 'segundo')).map(v => (v.id === 'v3' ? Object.assign(v, { avisoDias: 3 }) : v)), r = w.guarda('jefa', corta), a = w.ficha('v3');
  ok(r.ok && a.avisoDias === 3 && a.salarioBase === 100 && a.planilla === true && a.nota === 'n' && !w.lista().some(v => '_r' in v) && w.lista().every(v => v.nota === 'n'), 'el administrador principal con una lista recortada: queda su cambio y se conserva lo demás');
});
prueba('adelantos', () => {
  let w = M(), r = guarda(w, 'ana', 'adelantos', [Object.assign(adv('a1', 'ana'), { firma: 'https://a.test/nueva' }), Object.assign(adv('a3', 'ana'), { status: 'pendiente', cobroSemanal: 25 }), Object.assign(adv('a4', 'eva'), { status: 'pendiente', cobroSemanal: 25 })]); ok(r.ok && con(val(w, 'adelantos'), 'a1,a2,a3') && igual(val(w, 'adelantos').slice(0, 2), [adv('a1', 'ana'), adv('a2', 'eva')]) && val(w, 'adelantos')[2].status === 'pendiente', 'adelantos, equipo: entra lo suyo y lo de los demás queda');
  w = M(); r = guarda(w, 'segundo', 'adelantos', lee(w, 'segundo').adelantos.map(a => Object.assign(a, { monto: 1 })), { borrar: ['a1'] }); ok(r.ok && igual(val(w, 'adelantos'), [adv('a1', 'ana'), adv('a2', 'eva')]), 'adelantos, administrador secundario: guardar lo recibido no borra ni cambia nada');
  w = M(); r = guarda(w, '', 'adelantos', []); ok(!r.ok && val(w, 'adelantos').length === 2, 'adelantos: sin sesión no se guardan');
  w = M(); r = guarda(w, 'jefa', 'adelantos', [adv('a1', 'ana'), Object.assign(adv('a2', 'eva'), { monto: 70 })]); ok(r.ok && val(w, 'adelantos')[1].monto === 70, 'adelantos, administrador principal: igual que siempre');
});
prueba('solicitudes', () => {
  const s = { id: 's2', estado: 'aprobada', email: 'n2@prueba.test', primerNombre: 'Nueva', nota: 'z'.repeat(5000), otro: 'x' };
  for (const q of ['', 'ana', 'segundo']) { const w = M(), r = guarda(w, q, 'regSol', [s]), l = val(w, 'regSol'); ok(r.ok && con(l, 's2,s1') && l[0].estado === 'nueva' && l[0].nota.length === 1500 && !('otro' in l[0]) && l[1].cuenta === '1', 'solicitudes, ' + (q || 'formulario público') + ': agrega la suya y conserva las que había'); }
  { const w = M(), r = guarda(w, 'jefa', 'regSol', [s], { agregar: true }), l = val(w, 'regSol'); ok(r.ok && con(l, 's2,s1') && l[0].estado === 'nueva' && l[1].cuenta === '1', 'solicitudes: el formulario público abierto con la sesión de un administrador agrega igual que cualquiera'); }
  let w = M(); guarda(w, 'segundo', 'regSol', lee(w, 'segundo').regSol || []); ok(val(w, 'regSol')[0].cuenta === '1', 'solicitudes, administrador secundario: guardar lo recibido no borra datos');
  w = M(); guarda(w, '', 'regSol', [Object.assign({}, s, { email: 'N1@prueba.test' })]); ok(con(val(w, 'regSol'), 's1'), 'solicitudes: el mismo correo no entra dos veces');
  w = M(); guarda(w, 'segundo', 'nomAjustes', []); ok(val(w, 'nomAjustes').length === 1, 'ajustes de planilla: los guarda el administrador principal');
});
prueba('pagos', () => {
  const pg = (w, q, lista, mas) => w.pide(q, Object.assign({ action: 'guardarPagos', lista }, mas)), todos = w => ['pagos', 'pagos_2'].reduce((a, k) => a.concat(val(w, k) || []), []), orig = todos(M());
  const guardado = (w, id) => todos(w).find(p => p.id === id);
  for (const q of ['segundo']) { const w = M(), r = pg(w, q, pagosDe(lee(w, q)).concat(pago('p5', ['ana']))); ok(r.ok && todos(w).length === 5 && orig.every(p => igual(guardado(w, p.id), p)) && guardado(w, 'p5'), 'pagos, ' + q + ': entra el nuevo y los guardados quedan iguales');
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
  for (const q of ['segundo']) { const w = S(), antes = JSON.stringify(todos(w)), r = pg(w, q, [], { borrar: ['p1', 'p2', 'p3', 'p4'], quitarSoporte: ['p1'] }); ok(r.ok && JSON.stringify(todos(w)) === antes && r.data.guardado === false && r.data.descartados.includes('p1'), 'pagos, ' + q + ': no quita comprobantes ni soportes, y la respuesta lo dice'); }
  let w = S(), r = pg(w, 'jefa', todos(w).filter(p => p.id !== 'p2').map(p => { p = copia(p); delete p.soporte; return p; }), { borrar: ['p2'], quitarSoporte: ['p1'] }); ok(r.ok && todos(w).length === 3 && !todos(w).some(p => p.soporte), 'pagos, administrador principal: quita, como siempre');
  for (const e of ['', '1', '0']) { w = S({ props: { SESION_EXIGIR: e } }); const antes = JSON.stringify(w.cfg); r = pg(w, '', [pago('p7', ['ana'])], { borrar: ['p1'] }); ok(!r.ok && r.error === 'session' && JSON.stringify(w.cfg) === antes, 'pagos: sin sesión no se guardan (SESION_EXIGIR «' + e + '»)'); }
  w = M(); r = pg(w, 'segundo', pagosDe(lee(w, 'segundo')).concat(pago('p5', ['ana']))); ok(r.data.guardado === true && !r.data.descartados, 'pagos, administrador secundario: pagar dice «guardado»');
  w = M(); r = pg(w, 'segundo', pagosDe(lee(w, 'segundo')).map(p => Object.assign(p, { totalNeto: 1 }))); ok(r.data.guardado === false && r.data.descartados.length === 3, 'pagos, administrador secundario: cambiar uno guardado no queda, y la respuesta lo dice');
});
prueba('notificaciones y bitácora', () => {
  for (const q of ['', 'ana', 'eva', 'segundo']) { const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, q, 'notifprefs', {}); ok(!r.ok && (q || r.error === 'session') && JSON.stringify(w.cfg) === antes, 'notificaciones, ' + (q || 'sin sesión') + ': no se cambian'); }
  let w = M(); ok(guarda(w, 'jefa', 'notifprefs', { a: 1 }).ok && val(w, 'notifprefs').a === 1 && guarda(w, '', 'notifprefs', { a: 2 }, { robot: ROBOT }).ok && val(w, 'notifprefs').a === 2, 'notificaciones: las cambian el administrador principal y el robot');
  for (const q of ['', 'ana', 'eva', 'segundo']) { const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, q, 'pagos_anulados', [{ id: 'p1' }]); ok(!r.ok && JSON.stringify(w.cfg) === antes, 'comprobantes anulados, ' + (q || 'sin sesión') + ': no se cambian'); }
  for (const m of [{}, { robot: ROBOT }]) { const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, m.robot ? '' : 'jefa', 'pagos_anulados', [{ id: 'zz' }], m); ok(!r.ok && JSON.stringify(w.cfg) === antes, 'comprobantes anulados: solo los pone el servidor (' + (m.robot ? 'robot' : 'administrador principal') + ')'); }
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
  const F = mas => Object.assign({ id: 'd1', tipo: 'emp_adelanto', epiAdelantoId: 'a1', estado: 'firmado', certificado: 'c', firmantes: [{ email: 'Ana@prueba.test', firma: { img: 'x', ts: '2026-12-02T10:00:00Z' } }], data: { adelMonto: String(adv('a1', 'ana').monto) + '.00', adelCuotas: String(adv('a1', 'ana').cuotas || '') } }, mas), EN = Date.parse('2026-12-02T10:00:00Z'), D = (d, o) => { const w = pon(M(o || { props: { DOCS_TOKEN: 'llave-de-prueba' } }), [A({ status: 'por_firmar', docs: doc })]); if (d) w.docs = { d1: d }; w.pidio.length = 0; return w; };
  const firmado = A({ status: 'por_depositar', firmadoEn: 9, docs: { faltaFirma: false, certificado: 'de la pantalla', revisadoEn: 5, url: doc.url, id: 'd1', estado: 'firmado' } });
  const pide = Object.assign(A({ id: 'a7', status: 'por_firmar', docs: doc, monto: 100, cuotas: 3, cobroSemanal: 34, fechaInicio: '2026-12-01', createdAt: 5 }));
  let w = pon(M(), []), r = guarda(w, 'ana', 'adelantos', [pide]); ok(r.data.saved === true && igual(Object.entries(uno(w)).sort(), Object.entries(pide).sort()), 'adelanto propio: pedirlo queda tal cual');
  for (const mas of [{ status: 'activo' }, { status: 'por_depositar' }, { status: 'pagado' }, { cobroSemanal: 1 }, { modo: 'quincenal' }, { frozenDebited: 100 }, { ajustes: [1] }, { docs: Object.assign({}, doc, { estado: 'firmado' }) }]) { w = pon(M(), []); r = guarda(w, 'ana', 'adelantos', [Object.assign(copia(pide), mas)]); ok(r.data.saved === false && !val(w, 'adelantos').length && r.data.descartados.join() === 'a7', 'adelanto propio nuevo: ' + JSON.stringify(mas) + ' no queda, y la respuesta lo dice'); }
  for (const st of ['activo', 'por_firmar', 'por_depositar', 'pendiente', 'pendiente_tecnico']) for (const mas of [{ status: 'pagado' }, { status: 'activo', docs: Object.assign({}, doc, { id: 'otro' }) }, { monto: 1 }, { cuotas: 99 }, { pausas: ['2026-12-01'] }]) { const a = A({ status: st, docs: doc }); if (a.status === mas.status && !mas.docs) continue; w = pon(M(), [a]); r = guarda(w, 'ana', 'adelantos', [Object.assign(copia(a), mas)]); ok(r.data.saved === false && igual(uno(w), a) && r.data.vivos[0].monto === 50, 'adelanto propio ' + st + ': ' + Object.keys(mas) + ' = ' + (mas.status || '…') + ' no cambia'); }
  w = pon(M(), [A({ status: 'pendiente_tecnico' })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: doc, dpiNumber: 'n', contractText: 'k' })]); ok(r.data.saved === true && uno(w).status === 'por_firmar' && uno(w).dpiNumber === 'n', 'adelanto propio: completar el que inició el administrador');
  w = D(F()); r = guarda(w, 'ana', 'adelantos', [firmado]); ok(r.data.saved === true && !r.data.descartados && uno(w).status === 'por_depositar' && uno(w).docs.certificado === 'c' && uno(w).firmadoEn === EN && w.pidio.includes('getDoc'), 'adelanto propio: firmado en Docs pasa a «por depositar», con la fecha y el certificado de Docs');
  for (const [m, d, o] of [['Docs no contesta', null], ['Docs no lo tiene', undefined], ['aún no está firmado', F({ estado: 'parcial' })], ['es de otro adelanto', F({ epiAdelantoId: 'a2' })], ['es otro tipo de contrato', F({ tipo: 'otro' })], ['es por otro monto', F({ data: { adelMonto: '1', adelCuotas: F().data.adelCuotas } })], ['tiene otras cuotas', F({ data: { adelMonto: F().data.adelMonto, adelCuotas: '99' } })], ['firmó otra persona', F({ firmantes: [{ email: 'eva@prueba.test', firma: { img: 'x' } }] })], ['falta la firma', F({ firmantes: [{ email: 'ana@prueba.test' }] })], ['Docs pide su llave', F(), {}]]) { w = D(d, o); if (d === undefined) w.docs = {}; if (o) w.docsVieja = true; r = guarda(w, 'ana', 'adelantos', [firmado]); ok(r.ok && r.data.saved === false && igual(uno(w), A({ status: 'por_firmar', docs: doc })) && !w.pidio.includes('getDoc!'), 'adelanto propio, ' + m + ': sigue por firmar'); }
  w = D(F({ estado: 'parcial' })); guarda(w, 'ana', 'adelantos', [firmado]); guarda(w, 'ana', 'adelantos', [firmado]); ok(w.pidio.filter(x => x === 'getDoc').length === 1, 'adelanto propio: un «todavía no» se recuerda un momento'); w.docs.d1 = F(); Object.keys(w.cache).filter(k => k.startsWith('docsno_')).forEach(k => delete w.cache[k]); r = guarda(w, 'ana', 'adelantos', [firmado]); ok(r.data.saved === true, 'y al volver a preguntar, pasa');
  for (const props of [{}, { DOCS_TOKEN: 'llave-de-prueba' }]) { w = D(F(), { props }); r = guarda(w, 'ana', 'adelantos', [firmado]); ok(r.data.saved === true && uno(w).status === 'por_depositar' && w.aDocs.session === w.ses('ana') && ('token' in w.aDocs) === !!props.DOCS_TOKEN, 'adelanto propio, ' + (props.DOCS_TOKEN ? 'con' : 'sin') + ' la llave de Docs: pregunta con la sesión de quien pide'); }
  for (const q of ['eva', 'segundo']) { w = D(F()); r = guarda(w, q, 'adelantos', [firmado]); ok(r.data.saved === false && uno(w).status === 'por_firmar' && !w.pidio.includes('getDoc'), 'adelanto de otra persona, ' + q + ': ni se pregunta'); }
  w = pon(M(), [A({ status: 'pendiente_tecnico' })]); guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: Object.assign({}, doc, { estado: 'firmado' }) })]); ok(uno(w).status === 'por_firmar' && uno(w).docs.estado === 'enviado', 'adelanto propio: al completarlo queda enviado, no firmado');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: Object.assign({}, doc, { correo: false, correoError: 'cupo' }) })]); ok(r.data.saved === true && uno(w).docs.correoError === 'cupo', 'adelanto propio: queda anotado si el correo de firma no salió');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: Object.assign({}, doc, { faltaFirma: true }) })]); ok(r.data.saved === true && uno(w).docs.faltaFirma === true && uno(w).status === 'por_firmar', 'adelanto propio: queda anotado que falta la firma, y sigue por firmar');
  w = pon(M(), [A({ status: 'por_firmar', docs: doc })]); r = guarda(w, 'ana', 'adelantos', [A({ status: 'por_firmar', docs: { faltaFirma: true, certificado: 'c', revisadoEn: 5, url: doc.url, id: 'd1', estado: 'enviado' } })]); ok(r.data.saved === true && !r.data.descartados, 'adelanto propio: con los mismos datos en otro orden, la respuesta dice que quedó');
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
  const abre = salir => { const m = { 'sam_c:v': JSON.stringify(equipo()), 'sam_c:regsol': '[1]', 'sam_c:nomaj': '[1]', sam_adelantos: '[1]', 'epi:mailLog': '[1]', sam_pagos: JSON.stringify([pago('p1', ['ana']), pago('p3', ['eva'], { nomina: {} })]) };
    const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, localStorage: { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } } });
    vm.runInContext('var PG_SEEN_MAX = 0;' + corta('var V_COPIA=', ';\n') + ['v_copia', 'limpiarCopias', 'pg_guardarLocal', 'pg_load'].map(f => corta('function ' + f + '(', '\n}\n')).join('') + 'this.V = V_COPIA; limpiarCopias(' + salir + ');', cx); m.V = cx.V; return m; };
  let m = abre(false); ok(JSON.parse(m['sam_c:v']).every(v => Object.keys(v).every(k => LARGA.includes(k))) && !m['sam_c:regsol'] && !m['sam_c:nomaj'] && !m.sam_adelantos && JSON.parse(m.sam_pagos).length === 2, 'al abrir: la copia del equipo queda en lo general y se quitan las demás');
  ok(igual([...m.V], [...M().cx.EPI_FICHA_TODOS_]), 'la página y el servidor tienen la misma lista de campos generales');
  m = abre(true); ok(!m['sam_c:v'] && !m['epi:mailLog'] && con(JSON.parse(m.sam_pagos), 'p1'), 'al salir: no queda el equipo; solo los pagos que faltan por subir');
});

/* 6. El dinero: quién guarda un pago, montos contra reporte y tarifa, y quién borra un reporte (dinero.js) */
const COLUMNAS = M().cx.COLS, fila = r => COLUMNAS.map(c => (r[c] == null ? '' : r[c]));
const HOY = Date.now(), REP = () => [{ id: 'r1', categoria: 'Limpieza tradicional', reportadoPor: 'ana@prueba.test', total: 40 }, { id: 'r2', categoria: 'Limpieza profunda', reportadoPor: 'vieja@prueba.test', total: '' }, { id: 'r3', categoria: 'Ajuste', reportadoPor: 'ana@prueba.test', total: 15 },
  { id: 'r4', categoria: 'Reporte de Daños', reportadoPor: 'ana@prueba.test', total: '' }, { id: 'r5', categoria: 'Limpieza tradicional', reportadoPor: 'eva@prueba.test', total: 90, propiedad: 'Casa 2' }, { id: 'r6', categoria: 'Limpieza tradicional', reportadoPor: 'ana@prueba.test', total: 40, paid: true },
  { id: 'r7', categoria: 'Limpieza tradicional', reportadoPor: 'ana@prueba.test', total: 40, createdAt: HOY - 864e5 }].map(r => Object.assign({ createdAt: HOY, propiedad: 'Casa 1', fecha: '2026-12-01', paid: false }, r));
const conRep = o => { const w = M(o); w.hojas.Reportes = [COLUMNAS.slice(), ...REP().map(fila)]; w.cfg.find(f => f[0] === 'props')[1] = JSON.stringify([{ name: 'Casa 1' }, { name: 'Casa 2', tarifaEspecial: 90 }]);
  ['vendors', 'vendors_2'].forEach(k => { const f = w.cfg.find(x => x[0] === k); f[1] = JSON.stringify(JSON.parse(f[1]).map(v => Object.assign(v, { tarifaLimpieza: 40 }))); }); return w; };
const comp = (id, ts, mas) => { const t = ts.map(([q, tr, ad]) => { const s = tr.reduce((a, x) => a + x[1], 0); return { vendorEmail: q + '@prueba.test', vendorName: q, trabajos: tr.map(x => ({ repId: x[0], propiedad: 'Casa 1', fecha: '2026-12-01', monto: x[1] })), subtotal: s, adelanto: ad || 0, neto: s - (ad || 0) }; }), z = k => t.reduce((a, x) => a + x[k], 0);
  return Object.assign({ id, folio: 'F-' + id, tipo: 'lote', createdAt: HOY, tecnicos: t, totalBruto: z('subtotal'), totalDescuento: z('adelanto'), totalNeto: z('neto') }, mas); };
const paga = (w, q, lista, mas) => w.pide(q, Object.assign({ action: 'guardarPagos', lista }, mas)), pagado = (w, id) => ['pagos', 'pagos_2'].reduce((a, k) => a.concat(val(w, k) || []), []).find(p => p.id === id);
prueba('quién paga', () => {
  for (const q of ['ana', 'eva', 'ext', 'supe'].filter(x => M().login[x + '@prueba.test'])) { const w = conRep(), antes = JSON.stringify(w.cfg), r = paga(w, q, [comp('c1', [['ana', [['r1', 40]]]])], { borrar: ['p1'], revisados: ['p1'] }); ok(!r.ok && /administrador/.test(r.error) && JSON.stringify(w.cfg) === antes, 'pagos, ' + q + ': los guarda un administrador'); }
  for (const q of ['jefa', 'segundo']) { const w = conRep(), r = paga(w, q, [comp('c1', [['ana', [['r1', 40], ['r2', 40], ['r3', 15], ['r4', 0]], 20], ['eva', [['r5', 90]]]])]); ok(r.ok && pagado(w, 'c1') && !pagado(w, 'c1').revisar && !(r.data.revisar || []).length, 'pagos, ' + q + ': si todo cuadra con el reporte y la tarifa, no queda marcado'); }
  { const w = conRep(); ok(w.pide(null, { action: 'guardarPagos', robot: ROBOT, lista: [comp('c1', [['ana', [['r1', 41]]]])] }).ok && pagado(w, 'c1').revisar, 'pagos, robot: también se comparan'); }
});
prueba('montos', () => {
  const casos = { 'monto distinto al reporte': [comp('c1', [['ana', [['r3', 25]]]]), /comprobante dice Q25 y el reporte Q15/], 'sin monto en el reporte, distinto a la tarifa': [comp('c1', [['ana', [['r2', 55]]]]), /la tarifa es Q40/],
    'reporte que no existe': [comp('c1', [['ana', [['r99', 40]]]]), /no se encontró/], 'daños': [comp('c1', [['ana', [['r4', 5]]]]), /daños/],
    'subtotal': [(c => { c.tecnicos[0].subtotal = 60; return c; })(comp('c1', [['ana', [['r1', 40]]]])), /suman Q40 y el subtotal dice Q60/], 'totales': [comp('c1', [['ana', [['r1', 40]]]], { totalNeto: 400 }), /totales/], 'neto': [(c => { c.tecnicos[0].neto = 400; return c; })(comp('c1', [['ana', [['r1', 40]]]])), /neto/] };
  for (const n in casos) for (const q of ['segundo', 'jefa']) { const w = conRep(), r = paga(w, q, [casos[n][0]]), p = pagado(w, 'c1'); ok(r.ok && r.data.guardado && p && casos[n][1].test(p.revisar.join()) && (q === 'jefa' ? r.data.revisar[0].id === 'c1' : true), 'pagos, ' + n + ', ' + q + ': se guarda y queda para revisar'); }
  { const c = () => [comp('c1', [['ana', [['r3', 25]]]])], r2 = paga(conRep(), 'segundo', c()), r1 = paga(conRep(), 'jefa', c()), r0 = conRep().pide(null, { action: 'guardarPagos', robot: ROBOT, lista: c() });
    ok(r2.ok && r2.data.guardado && !('revisar' in r2.data) && !/revisar|Q25|Q15/.test(JSON.stringify(r2.data)), 'pagos: la respuesta al administrador secundario no trae la marca ni sus motivos');
    ok(r1.data.revisar[0].id === 'c1' && /Q25/.test(r1.data.revisar[0].motivos.join()) && r0.data.revisar[0].id === 'c1', 'pagos: al administrador principal y al robot sí les llega'); }
  { const w = conRep(), dos = comp('c1', [['ana', [['r1', 40], ['r1', 40]]]]), r = paga(w, 'jefa', [dos], { porPagar: ['c1'] }); ok(r.ok && !r.data.guardado && !pagado(w, 'c1') && !r.data.revisar.length, 'pagos, trabajo repetido en uno nuevo: no se guarda ni queda para revisar');
    paga(w, 'jefa', [comp('c1', [['ana', [['r1', 40]]]])]); paga(w, 'jefa', [dos]); ok(/dos veces/.test(pagado(w, 'c1').revisar.join()), 'pagos, trabajo repetido en uno que ya estaba: queda para revisar'); }
  { const w = conRep(); w.hojas.Reportes[1][COLUMNAS.indexOf('total')] = 70; paga(w, 'jefa', [comp('c1', [['ana', [['r1', 70]]]])]); ok(/la tarifa es Q40/.test(pagado(w, 'c1').revisar.join()), 'pagos, reporte distinto a la tarifa: se guarda y queda para revisar'); }
  { const w = conRep(); w.pide('ana', { action: 'saveReport', data: { id: 'r9', propiedad: 'Casa 1', fecha: '2026-12-01', categoria: 'Ajuste', reportadoPor: 'ana@prueba.test', total: '75' } }); const c = () => [comp('c1', [['ana', [['r9', 75]]]])]; paga(w, 'jefa', c()); ok(/falta confirmar el monto/.test(pagado(w, 'c1').revisar.join()), 'pagos, monto sin confirmar: se guarda y queda para revisar');
    const w2 = conRep(); w2.pide('ana', { action: 'saveReport', data: { id: 'r9', propiedad: 'Casa 1', categoria: 'Ajuste', reportadoPor: 'ana@prueba.test', total: '75' } }); w2.pide('jefa', { action: 'saveReport', data: { id: 'r9', propiedad: 'Casa 1', categoria: 'Ajuste', reportadoPor: 'ana@prueba.test', total: 75, montoVisto: true } }); paga(w2, 'jefa', c()); ok(!pagado(w2, 'c1').revisar, 'y si ya se confirmó, no'); }
  const w = conRep(); paga(w, 'segundo', [comp('c1', [['ana', [['r3', 25]]]], { revisar: ['x'] })]); const marca = pagado(w, 'c1').revisar;
  ok(!lee(w, 'segundo').pagos.concat(lee(w, 'ana').pagos).some(p => p.revisar) && lee(w, 'jefa').pagos.some(p => p.revisar), 'pagos: la marca la ve solo el administrador principal');
  const sin = pagosDe(lee(w, 'jefa')).map(p => { p = copia(p); delete p.revisar; return p; }); paga(w, 'jefa', sin); ok(igual(pagado(w, 'c1').revisar, marca), 'pagos: guardar con una pantalla que no conoce la marca no la quita');
  paga(w, 'segundo', [], { revisados: ['c1'] }); ok(igual(pagado(w, 'c1').revisar, marca), 'pagos: el administrador secundario no quita la marca');
  paga(w, 'jefa', pagosDe(lee(w, 'jefa')), { revisados: ['c1'] }); ok(pagado(w, 'c1') && !pagado(w, 'c1').revisar, 'pagos: «Ya lo revisé» la quita');
  paga(w, 'jefa', pagosDe(lee(w, 'jefa')).map(p => (p.id === 'c1' ? Object.assign(copia(p), { soporte: { url: 'https://x.test/a' } }) : p))); ok(pagado(w, 'c1').soporte && !pagado(w, 'c1').revisar, 'pagos: adjuntar el depósito no vuelve a comparar');
});
prueba('borrar reportes', () => {
  const borra = (w, q, id, mas) => w.pide(q, Object.assign({ action: 'deleteReport', id }, mas)), ids = w => w.pide('jefa', { action: 'getAll', light: false }).data.reports.map(r => r.id), filas = w => w.hojas.Reportes.length;
  for (const [q, id] of [['ana', 'r1'], ['ana', 'r2'], ['segundo', 'r7'], ['jefa', 'r6'], ['jefa', 'r5']]) { const w = conRep(), n = filas(w), cat = w.hojas.Reportes.find(f => f[0] === id)[4], r = borra(w, q, id), f = w.hojas.Reportes.find(x => x[0] === id);
    ok(r.ok && r.data.deleted && filas(w) === n && f[4] === 'Borrado' && JSON.parse(f[27]).categoria === cat && JSON.parse(f[27]).por === q + '@prueba.test' && w.hojas.Reportes[0][27] === 'borrado' && !ids(w).includes(id) && w.pide('jefa', { action: 'getReport', id }).data.report === null, 'reporte, ' + q + ' borra ' + id + ': se marca, la fila queda y ya no sale'); }
  for (const [q, id, m] of [['ana', 'r5', /tuyo/], ['ana', 'r6', /pagado/], ['ana', 'r7', /hoy/], ['eva', 'r1', /tuyo/], ['ext', 'r1', /tuyo/]]) { const w = conRep(), antes = JSON.stringify(w.hojas.Reportes), r = borra(w, q, id); ok(!r.ok && m.test(r.error) && JSON.stringify(w.hojas.Reportes) === antes, 'reporte, ' + q + ' no borra ' + id + ' y se le dice por qué'); }
  let w = conRep(); ok(borra(w, '', 'r1').error === 'session' && ids(w).includes('r1'), 'reporte: sin sesión no se borra');
  w = conRep(); borra(w, 'ana', 'r1'); let r = w.pide('ana', { action: 'saveReport', data: REP()[0] }); ok(r.ok && r.data.borrado && !ids(w).includes('r1') && filas(w) === 8, 'reporte borrado: un envío atrasado no lo revive');
  ok(borra(w, 'jefa', 'r1').data.ya && borra(w, 'jefa', 'nada').data.deleted === false, 'reporte: borrar dos veces, o uno que no está, no cambia nada');
  paga(w, 'jefa', [comp('c1', [['ana', [['r1', 40]]]])]); ok(/se borró/.test(pagado(w, 'c1').revisar.join()), 'pagos, reporte borrado: se guarda y queda para revisar');
  ok(!w.cx.formulariosDelDia_('2026-12-01').some(x => x.categoria === 'Borrado') && !w.cx.acLeerReportes_().some(x => x.id === 'r1'), 'reporte borrado: no cuenta como limpieza ni como evidencia');
});

/* 7. Los datos de una persona viven en la hoja, no en el código */
prueba('datos', () => {
  const raiz = PAGINAS[0][1].replace(/app\.jsx$/, ''), src = fs.readFileSync(PAGINAS[0][1], 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); if (i < 0) throw new Error('falta ' + m); return src.slice(i, src.indexOf(fin, i) + fin.length); };
  const correos = ['app.jsx', ...fs.readdirSync(raiz + 'apps-script').map(f => 'apps-script/' + f)].filter(f => /[\w.]+@(gmail|hotmail|outlook|yahoo|icloud|live)\.\w/i.test(fs.readFileSync(raiz + f, 'utf8')));
  ok(!correos.length, 'el código no lleva correos personales' + (correos.length ? ' → ' + correos.join() : ''));
  const cx = vm.createContext({}); vm.runInContext('var ADV_DEFAULT_START="2020-01-01"; function normNm(s){return String(s||"").toLowerCase().trim();} function vendorDisplay(v){return v.name||"";}' + corta('function nomVendorEmail(', '\n') + corta('var NOM_FALTA', '\n') + corta('function nom_ficha(', '\n}\n') + corta('function adv_migrate(', '\n}\n'), cx);
  const nom = (fecha, desde, base) => ({ tipo: 'nomina', fechaPago: fecha, rangoDesde: desde, nomina: { email: 'Eva@prueba.test', puesto: 'Prueba', base, bonif: 5, inicio: '2020-02-01' } });
  const pagos = [nom('2021-02-28', '2021-02-16', 20), nom('2021-01-31', '2021-01-16', 10), { tipo: 'lote', fechaPago: '2021-03-01' }], eva = { id: 'v4', tipo: 'interno', email: 'eva@prueba.test' };
  let r = cx.nom_ficha([eva, { id: 'v3', tipo: 'interno', email: 'ana@prueba.test', advSaldo: 1 }], pagos);
  ok(igual(r[0], Object.assign({}, eva, { planilla: true, puesto: 'Prueba', salarioBase: 20, bonifDecreto: 5, inicioLaboral: '2020-02-01', planillaDesde: '2021-01-16' })) && igual(r[1], { id: 'v3', tipo: 'interno', email: 'ana@prueba.test' }) && igual(Object.keys(cx.NOM_FALTA), ['v4']), 'planilla: lo que falta en la ficha sale de sus propios comprobantes');
  const llena = Object.assign({}, r[0], { salarioBase: 99, puesto: '' }); r = cx.nom_ficha([llena, Object.assign({}, eva, { planilla: false }), Object.assign({}, eva, { _r: 1 })], pagos);
  ok(igual(r[0], llena) && r[1].salarioBase == null && r[2].planilla == null && !Object.keys(cx.NOM_FALTA).length, 'planilla: lo que la ficha ya dice no cambia, ni la de quien no está en planilla');
  r = cx.adv_migrate([{ id: 'a1', vendorName: 'Eva', fechaDeposito: '2021-01-01' }], [{ name: 'Eva', email: 'eva@prueba.test' }]);
  ok(r.changed && r.list.length === 1 && r.list[0].vendorEmail === 'eva@prueba.test' && r.list[0].fechaInicio === '2021-01-01', 'adelantos: la carga ordena los que hay y no agrega ninguno');
});
console.log(bien + ' bien'); process.exit(fallo);
