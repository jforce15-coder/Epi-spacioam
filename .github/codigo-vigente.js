/* El correo automático de la ruta (notificarDia_, apps-script/Código.js) lleva el mismo código de acceso que la app
   (codigoVigente, app.jsx). Con dobles y sin red: corre las dos funciones de verdad y compara lo que sale en el correo, en
   las dos semanas de varias quincenas y en cada modo. Los códigos y las propiedades son inventados.
   node .github/codigo-vigente.js [carpeta] */
process.env.TZ = 'America/Guatemala';   // la zona del Apps Script (appsscript.json)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { mundo, RAIZ } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
process.exitCode = 1;

/* La función de la app, sacada de app.jsx, con el motor que la app carga (sched-engine.js). */
const jsx = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8');
const trozo = (desde, hasta) => { const a = jsx.indexOf(desde), b = jsx.indexOf(hasta, a); if (a < 0 || b < 0) throw new Error('app.jsx cambió: no encuentro «' + (a < 0 ? desde : hasta) + '»'); return jsx.slice(a, b); };
const app = vm.createContext({ console }); app.window = app;
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'sched-engine.js'), 'utf8'), app);
vm.runInContext(trozo('function normalize(s)', 'function similarity(') + trozo('function semanaKey(', 'function withCodigoQuincena('), app);

const A = 'Z0 - Árbol - 101', K = app.normalize(A), VIEJO = 'viejo-0', masDias = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const w = mundo(), TEC = { id: 'v3', email: 'ana@prueba.test', name: 'Ana', active: true, tipo: 'interno' };
/* Lo que sale en el correo de verdad: los datos de la parada, el texto de la lista y la plantilla ya armada. */
function correo(codigos, fecha, viejo, tipo, prop) {
  const sale = []; w.cx.notify = p => { sale.push(p); return { sent: 1 }; }; w.cx.schedGuardar_ = () => {}; w.bit = []; w.cx.bitLog_ = (t, d) => { w.bit.push(t + ': ' + d); };
  w.cx.getConfig = () => { if (codigos instanceof Error) throw codigos; return { codigos, schedules: [] }; };
  w.cx.notificarDia_([{ id: 's', fecha, propiedad: prop || A, vendorEmail: TEC.email, tipo: 'Limpieza', habitaciones: 1, codigoAcceso: viejo }], [TEC], fecha, tipo || 'programacion');
  if (sale.length !== 1) throw new Error('salieron ' + sale.length + ' correos');
  const d = sale[0].data, c = d.paradas[0].codigo, m = w.cx.buildEmailByType_(sale[0].type, d);
  const lista = (/ · código (.*)$/.exec(d.limpiezas) || [])[1] || '', enTexto = (/ · código (\S+)/.exec(m.text) || [])[1] || '';
  if (lista !== c || enTexto !== c || (c ? !m.html.includes('>' + c + '</div>') : /Código<\/div>/.test(m.html))) throw new Error('la parada, la lista y la plantilla no dicen lo mismo');
  return c;
}
const igualQueApp = (nombre, codigos, fecha, viejo, espera, prop) => {
  let e; try { e = correo(codigos, fecha, viejo, 'programacion', prop); } catch (x) { e = 'error: ' + x.message; }
  const a = app.codigoVigente(codigos, prop || A, fecha, viejo);
  return e === a && (espera === undefined || a === espera) ? null : nombre + ' ' + fecha + ': el correo dice «' + e + '», la app «' + a + '»' + (espera === undefined ? '' : ', debía ser «' + espera + '»');
};

/* 1. Los 14 días de cada quincena, con el cambio de año y los cambios de hora de otros países */
const QUINCENAS = ['2025-12-29', '2026-03-09', '2026-10-19', '2026-12-14', '2026-12-28', '2027-01-11', '2027-12-27'];
const MODOS = {
  'el de la quincena': [q => ({ [q]: { [K]: 'nuevo-1' }, [masDias(q, -14)]: { [K]: VIEJO }, [masDias(q, 14)]: { [K]: 'despues-2' } }), 'nuevo-1'],
  'permanente': [q => ({ __cfg: { [K]: { mode: 'permanent', permCode: ' fijo-3 ' } }, [q]: { [K]: 'nuevo-1' } }), 'fijo-3'],
  'permanente sin escribir': [q => ({ __cfg: { [K]: { mode: 'permanent', permCode: '' } }, [q]: { [K]: 'nuevo-1' } }), 'nuevo-1'],
  'no usa código': [q => ({ __cfg: { [K]: { mode: 'none' } }, [q]: { [K]: 'nuevo-1' } }), ''],
  'quincena sin cargar': [q => ({ [masDias(q, -14)]: { [K]: VIEJO } }), ''],
  'nunca se le cargó uno': [q => ({ [q]: { otra: 'otro-4' } }), VIEJO],
  'sin nada guardado': [() => ({}), VIEJO]
};
for (const [modo, [arma, espera]] of Object.entries(MODOS)) {
  const malos = [];
  QUINCENAS.forEach(q => { for (let i = 0; i < 14; i++) malos.push(igualQueApp(modo, arma(q), masDias(q, i), VIEJO, espera)); });
  const m = malos.filter(Boolean); ok(!m.length, modo + ': igual que la app los 14 días de ' + QUINCENAS.length + ' quincenas' + (m.length ? ' → ' + m.length + ' días mal; ' + m[0] : ''));
}

/* 2. La semana del 4-ene-2027 y los tres correos de ruta */
for (const tipo of ['programacion', 'programacionAnticipada', 'programacionCambio']) ok(correo(MODOS['el de la quincena'][0]('2026-12-28'), '2027-01-04', VIEJO, tipo) === 'nuevo-1', tipo + ' del 4-ene-2027 lleva el código cargado el 28-dic');

/* 3. Mezclas: semanal de antes, nombres con tildes y dobles espacios, vacíos y varios modos a la vez */
const partes = [{}, { '2026-12-28': { [K]: ' q-1 ' } }, { '2027-01-04': { [K]: 's-2' } }, { '2026-12-28': { [K]: '  ' } }, { '2026-06-01': { [K]: VIEJO } }, { '2026-12-28': null }], cfgs = [undefined, { mode: 'none' }, { mode: 'permanent', permCode: 'f-3' }, { mode: 'permanent' }, { mode: 'temp' }];
const malos = []; let n = 0;
for (const a of partes) for (const b of partes) for (const c of cfgs) for (const f of ['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04', '2027-01-10', '2027-01-11']) for (const v of [VIEJO, '', undefined]) for (const p of [A, '  z0 -  ARBOL – 101 ']) {
  n++; malos.push(igualQueApp('mezcla', Object.assign({}, a, b, c ? { __cfg: { [K]: c } } : {}), f, v, undefined, p));
}
const m = malos.filter(Boolean); ok(!m.length, n + ' mezclas dan lo mismo que la app' + (m.length ? ' → ' + m.length + ' distintas; ' + m[0] : ''));

/* 4. Si los códigos no se pueden leer, el correo sale sin código y queda en la bitácora */
for (const [que, roto] of [['la hoja falla', new Error('hoja')], ['el dato está cortado', '{"2026-12-28":{"z0']]) ok(correo(roto, '2027-01-04', VIEJO) === '' && w.bit.some(b => /^error: No pude leer los códigos/.test(b)), que + ': sin código viejo y anotado en la bitácora');

/* 5. A quién le sale: un trabajo sin persona, uno cancelado o el de una ficha inactiva no manda correo ni cambia su fila.
   Los tres correos de ruta; al lado va siempre el trabajo de otra persona, que sí sale y queda confirmado. */
const FICHAS = [{ id: 'v9', email: 'sinaviso@prueba.test', notifEmail: '', name: 'Sin aviso', active: true }, { id: 'v8', email: 'baja@prueba.test', name: 'Baja', active: false }, { id: 'v7', email: 'otra@prueba.test', notifEmail: 'baja@prueba.test', name: 'Otra', active: true }, TEC];
function envio(filaRara, tipo) {
  const filas = [Object.assign({ id: 'raro', fecha: '2027-01-04', propiedad: 'Casa Rara', tipo: 'Limpieza', habitaciones: 1, estado: 'tentativa', codigoAcceso: '' }, filaRara), { id: 'bien', fecha: '2027-01-04', propiedad: A, vendorEmail: TEC.email, tipo: 'Limpieza', habitaciones: 1, estado: 'tentativa' }];
  const sale = [], bit = []; let hoja = filas;
  Object.assign(w.cx, { getConfig: () => JSON.parse(JSON.stringify({ codigos: {}, schedules: filas })), schedGuardar_: l => { hoja = l; }, bitLog_: (t, d) => { bit.push(d); }, notify: p => { sale.push(p); return { sent: 1 }; } });
  const cuantos = w.cx.notificarDia_(filas, FICHAS, '2027-01-04', tipo), de = id => JSON.stringify(hoja.find(x => x.id === id));
  return { solo: cuantos === 1 && sale.length === 1 && sale[0].to[0] === TEC.email && !/Casa Rara/.test(JSON.stringify(sale)), igual: de('raro') === JSON.stringify(filas[0]), bien: JSON.parse(de('bien')).estado === 'confirmada', bit: bit.join(' | ') };
}
for (const [que, rara, nota] of [
  ['sin persona asignada', [{ vendorEmail: '' }, { vendorEmail: '  ' }, {}], /sin asignar.*Casa Rara/],
  ['cancelado', [{ vendorEmail: TEC.email, estado: 'cancelada', canceladaPor: 'administrador' }, { vendorEmail: 'sinaviso@prueba.test', estado: 'cancelada', notificadoEn: '2027-01-01' }], null],
  ['de una ficha inactiva', [{ vendorEmail: 'baja@prueba.test' }], /inactiva/]]) {
  const mal = []; for (const tipo of ['programacion', 'programacionAnticipada', 'programacionCambio']) for (const x of rara) { const r = envio(x, tipo); if (!r.solo || !r.igual || !r.bien || (nota && !nota.test(r.bit))) mal.push(tipo + ' ' + JSON.stringify(r)); }
  ok(!mal.length, 'un trabajo ' + que + ' no manda correo ni cambia su fila' + (nota ? ', y queda en la Bitácora' : '') + (mal.length ? ' → ' + mal[0] : ''));
}

console.log(bien + ' bien'); process.exitCode = fallo;
