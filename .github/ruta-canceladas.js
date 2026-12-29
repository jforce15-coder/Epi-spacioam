/* El correo automático de la ruta (notificarDia_, apps-script/Código.js) deja fuera los trabajos cancelados y no les cambia
   el estado, igual que el correo que se manda desde la app (enviarRuta, app.jsx). Con dobles y sin red: corre las dos
   funciones de verdad con las mismas filas y compara a quién le sale, qué paradas lleva y cómo quedan las filas.
   Después revisa que solo se confirme lo que salió, de quién es cada trabajo y que las corridas lean el equipo completo.
   node .github/ruta-canceladas.js [carpeta] */
process.env.TZ = 'America/Guatemala';   // la zona del Apps Script (appsscript.json)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { mundo, RAIZ } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
process.exitCode = 1;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), copia = x => JSON.parse(JSON.stringify(x)), F = '2027-01-04', T = '@prueba.test';
const EQUIPO = ['ana', 'eva', 'leo'].map(n => ({ id: n, email: n + T, name: n, active: true }));
const fila = (id, quien, mas) => Object.assign({ id, fecha: F, propiedad: 'Casa ' + id, vendorEmail: quien + T, tipo: 'Limpieza', habitaciones: 1, orden: 1, estado: 'tentativa' }, mas);
const baja = { estado: 'cancelada', estadoPrev: 'confirmada', notificadoEn: '2027-01-01', canceladaPor: 'administrador', cancelPaga: true, cancelMonto: 10 };

/* Lo que hace el servidor: los correos (con la plantilla ya armada) y las filas que guarda. */
const w = mundo();
function servidor(filas, tipo, solo, enHoja) {
  const correos = []; let guardadas = null;
  Object.assign(w.cx, { getConfig: () => copia({ codigos: {}, schedules: enHoja || filas }), bitLog_() {}, schedGuardar_: l => { guardadas = copia(l); },
    notify: p => { const m = w.cx.buildEmailByType_(p.type, p.data); correos.push({ a: p.to[0], tipo: p.type, total: p.data.total, paradas: p.data.paradas.map(x => x.propiedad), todo: p.data.limpiezas + m.html + m.text }); return { sent: 1 }; } });
  const n = w.cx.notificarDia_(copia(filas), copia(EQUIPO), F, tipo, solo);
  return { n, correos, filas: guardadas || copia(enHoja || filas) };
}
/* Lo que hace la app: su propia función, sacada de app.jsx. */
const jsx = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8'), a = jsx.indexOf('function enviarRuta('), b = jsx.indexOf('/* El botón de siempre', a);
if (a < 0 || b < 0) throw new Error('app.jsx cambió: no encuentro enviarRuta');
function app(filas, solo) {
  const correos = [], nada = () => {}, cx = vm.createContext({ schedules: copia(filas), tecs: copia(EQUIPO), hoy: 'hoy', SCHED: w.cx.SCHED, codigos: {}, codigoVigente: () => '', vendorDisplay: v => v.name, fmtDate: f => f, schedDiaNombre: () => '',
    aviso: nada, bitacora: nada, setTocados: nada, setTecCambio: nada, notifyTemplate: (to, tipo, d) => correos.push({ a: to[0], total: d.total, paradas: d.paradas.map(x => x.propiedad) }) });
  vm.runInContext(jsx.slice(a, b), cx);
  const r = cx.enviarRuta(F, { soloEmails: solo, auto: true });
  return { n: r ? r.tecnicos : 0, correos: copia(correos), filas: r ? copia(r.lista) : copia(filas) };
}
const corto = c => c.map(x => [x.a, x.total, x.paradas]), estados = l => l.map(s => [s.id, s.estado, !!s.notificadoEn]);

const FILAS = [fila('A1', 'ana'), fila('A2', 'ana', Object.assign({ orden: 2 }, baja)), fila('A3', 'ana', { orden: 3, estado: 'cancelada', canceladaPor: 'sistema' }), fila('E1', 'eva', baja),
  fila('L1', 'leo', { estado: 'confirmada', notificadoEn: '2027-01-01' }), fila('L2', 'leo', { fecha: '2027-01-05' })];
for (const [tipo, solo] of [['programacion'], ['programacionAnticipada', EQUIPO.map(v => v.email)], ['programacionCambio']]) {
  const s = servidor(FILAS, tipo, solo), p = app(FILAS, solo), de = id => s.filas.find(x => x.id === id);
  ok(igual(corto(s.correos), [['ana' + T, '1', ['Casa A1']], ['leo' + T, '1', ['Casa L1']]]) && s.correos.every(c => c.tipo === tipo), tipo + ': cada quien recibe solo lo que sigue en pie → ' + JSON.stringify(corto(s.correos)));
  ok(!/Casa (A2|A3|E1)/.test(s.correos.map(c => c.todo).join('')), tipo + ': ni la lista ni la plantilla nombran un trabajo cancelado');
  ok(s.n === 2 && !s.correos.some(c => c.a === 'eva' + T), tipo + ': a quien solo le quedan cancelados no le sale la ruta y no se cuenta');
  ok(FILAS.filter(x => x.estado === 'cancelada').every(x => igual(de(x.id), x)), tipo + ': lo cancelado queda exactamente igual, con quién lo canceló y su pago');
  ok(de('A1').estado === 'confirmada' && !!de('A1').notificadoEn && de('L2').estado === 'tentativa', tipo + ': lo enviado queda confirmado y otro día no se toca');
  ok(igual(corto(s.correos), corto(p.correos)) && igual(estados(s.filas), estados(p.filas)) && s.n === p.n, tipo + ': los mismos correos y las mismas filas que desde la app');
}
/* Solo cancelados en todo el día: ni un correo, ni una fila distinta */
const solas = [fila('E1', 'eva', baja), fila('E2', 'eva', { estado: 'cancelada' })], v = servidor(solas, 'programacion');
ok(v.n === 0 && !v.correos.length && igual(v.filas, solas) && igual(app(solas).correos, []), 'un día con todo cancelado: no sale nada y nada cambia');
/* Las 6 am mandan solo lo nuevo, y en la hoja esa persona tiene uno cancelado */
const c = servidor([fila('A9', 'ana')], 'programacionCambio', undefined, [fila('A2', 'ana', baja), fila('A9', 'ana')]);
ok(c.n === 1 && igual(estados(c.filas), [['A2', 'cancelada', true], ['A9', 'confirmada', true]]), 'un trabajo nuevo de la mañana no vuelve a confirmar el que tenía cancelado');
/* Volver a mandar no lo revive */
ok(servidor(servidor(FILAS, 'programacion').filas, 'programacion').filas.filter(x => x.estado === 'cancelada').length === 3, 'mandar la ruta dos veces tampoco lo cambia');

/* ── Solo se confirma lo que salió ── */
function manda(filas, o) {   // o: { hoja, fichas, tipo, solo, sale: correo → cuántos salieron }
  o = o || {}; const correos = [], bit = []; let hoja = copia(o.hoja || filas);
  Object.assign(w.cx, { getConfig: () => copia({ codigos: {}, schedules: o.hoja || filas }), bitLog_: (t, d) => { bit.push(d); }, schedGuardar_: l => { hoja = copia(l); },
    notify: p => { const sent = o.sale ? o.sale(p.to[0]) : 1; correos.push([p.to[0], p.data.paradas.map(x => x.propiedad)]); return { sent }; } });
  let n; try { n = w.cx.notificarDia_(copia(filas), copia(o.fichas || EQUIPO), F, o.tipo || 'programacion', o.solo); } catch (e) { n = 'se cortó'; }
  return { n, correos, bit: bit.join(' | '), hechas: hoja.filter(x => x.notificadoEn).map(x => x.id), hoja };
}
const dos = [fila('A1', 'ana'), fila('L1', 'leo')];
for (const [que, sale] of [['no sale', a => (a === 'ana' + T ? 0 : 1)], ['falla', a => { if (a === 'ana' + T) throw new Error('x'); return 1; }]]) {
  const r = manda(dos, { sale });
  ok(r.n === 1 && igual(r.hechas, ['L1']) && igual(r.hoja[0], dos[0]) && /no salió a ana@/.test(r.bit) && !/enviada a ana@/.test(r.bit), 'si un correo ' + que + ', sus filas quedan como estaban, la Bitácora dice «no salió» y los demás siguen');
}
const enHoja = [fila('vieja', 'ana'), fila('nueva', 'ana'), Object.assign(fila('nueva', 'ana'), { propiedad: 'Casa otra' }), fila('nueva', 'leo')];
ok(igual(manda([enHoja[1]], { hoja: enHoja, tipo: 'programacionCambio' }).hoja.map(x => !!x.notificadoEn), [false, true, false, false]), 'el correo de la mañana confirma solo las filas que llevaba, aunque esa persona tenga otras ese día o se repita un id');

/* ── De quién es cada trabajo: la regla de la app (schedMatchesVendor) ── */
const cxa = vm.createContext({}), i = jsx.indexOf('function emailKey('), j = jsx.indexOf('function repMatchesVendor(', i);
if (i < 0 || j < 0) throw new Error('app.jsx cambió: no encuentro schedMatchesVendor');
vm.runInContext(jsx.slice(i, j), cxa);
const FICHAS = [{ id: 'v1', email: 'nueva' + T, prevEmails: ['Vieja' + T], name: 'Ana', active: true }, { id: 'v2', email: 'leo' + T, notifEmail: 'avisos' + T, name: 'Leo', active: true }, { id: 'v3', email: 'baja' + T, name: 'Baja', active: false }];
const de = (vendorEmail, vendorId) => Object.assign(fila('x', ''), { vendorEmail, vendorId });
for (const [que, f, a] of [['con un correo anterior de la persona', de('vieja' + T), 'nueva' + T], ['con su id y sin correo', de('', 'v1'), 'nueva' + T], ['con su id y un correo que ya no está', de('nadie' + T, 'v1'), 'nueva' + T], ['con espacios y mayúsculas', de(' Leo@prueba.test\n'), 'avisos' + T], ['con el correo de avisos', de('avisos' + T), 'avisos' + T]]) {
  const r = manda([f], { fichas: FICHAS }); ok(igual(r.correos, [[a, ['Casa x']]]) && igual(r.hechas, ['x']), 'un trabajo ' + que + ' le llega a su ficha y queda confirmado → ' + JSON.stringify(r.correos));
}
const j2 = manda([Object.assign(de('vieja' + T), { id: 'a' }), Object.assign(de('nueva' + T, 'v1'), { id: 'b' })], { fichas: FICHAS });
ok(j2.n === 1 && j2.correos.length === 1 && j2.hechas.length === 2, 'los trabajos de una persona con su correo anterior y el nuevo van en una sola ruta');
ok(manda([de('vieja' + T)], { fichas: FICHAS, tipo: 'programacionAnticipada', solo: ['nueva' + T] }).n === 1 && manda([de('leo' + T)], { fichas: FICHAS, tipo: 'programacionAnticipada', solo: ['nueva' + T] }).n === 0, 'el anticipado reconoce el correo anterior y no le sale a nadie más');
const distintas = [];
for (const e of ['', ' ', undefined, 'nueva' + T, 'VIEJA' + T + ' ', 'leo' + T, 'avisos' + T, 'baja' + T, 'nadie' + T]) for (const id of [undefined, '', 'v1', ' v2 ', 'v3', 'v9']) {
  const f = de(e, id), r = w.cx.fichaDe_ ? w.cx.fichaDe_(f, FICHAS) : undefined, suyas = FICHAS.filter(v => cxa.schedMatchesVendor(f, v));
  if (r === undefined || (r ? !suyas.includes(r) : suyas.length)) distintas.push(JSON.stringify([e, id]));
}
ok(!distintas.length, 'la ficha que encuentra siempre es una de las que da la app, y si la app no da ninguna tampoco hay' + (distintas.length ? ' → ' + distintas.length + ' distintas' : ''));

/* ── Las corridas automáticas leen el equipo completo (vendors, vendors_2…) ── */
const c0 = mundo().cx, HOY = c0.Utilities.formatDate(new Date(), 'GMT-6', 'yyyy-MM-dd');
const PARTIDO = { vendors: [{ id: 'p1', email: 'uno' + T, name: 'Uno', active: true }], vendors_n: 2, vendors_2: [{ id: 'p2', email: 'dos' + T, name: 'Dos', active: true, isAdmin: true, avisoDias: 3 }], props: [], ausencias: [],
  reservas: [{ id: 'r', propiedad: 'Casa 1', checkIn: '2020-01-01', checkOut: HOY }], reservasSync: '', schedules: [{ id: 'h', fecha: HOY, propiedad: 'Casa 1', vendorEmail: 'dos' + T, tipo: 'Limpieza', estado: 'confirmada', notificadoEn: HOY }] };
function corrida(nombre, sync, cfg = PARTIDO) {
  const cx = mundo().cx, vio = [], correos = [], tipos = [], ve = l => vio.push((l || []).map(v => v.email).join());
  Object.assign(cx, { getConfig: () => copia(cfg), syncReservas: () => sync || { ok: true, reservas: PARTIDO.reservas }, schedGuardar_() {}, bitLog_() {}, formulariosDelDia_: () => [], reportesRecientes_: () => [], ratingsGuardados_: () => ({}), avisarAdmins_() {},
    notificarDia_: (a, v, f, tipo) => { ve(v); tipos.push(tipo); return 0; }, cancelarHuerfanas_: (l, r, v) => { ve(v); return { lista: l, canceladas: [] }; }, notify: p => { correos.push(String(p.to)); return { sent: 1 }; } });
  cx.SCHED.programar = o => { ve(o.vendors); return { asignaciones: [], sinAsignar: [], alertas: [], desde: HOY, hasta: HOY }; };
  cx.SCHED.revisionMatutina = o => { ve(o.vendors); return { nuevas: [], sinAsignar: [], alertas: [] }; };
  if (nombre === 'redSalidas_') cx.redSalidas_(HOY, { lectura: { ok: true, reservas: [{ id: 'q', propiedad: 'Casa 2', checkIn: '2020-01-01', checkOut: HOY }] } }); else { cx.redSalidas_ = () => null; cx[nombre](); }
  return { vio, correos, tipos };
}
const TODOS = 'uno' + T + ',dos' + T;
for (const n of ['cronProgramar18', 'cronRevisar06', 'redSalidas_']) { const r = corrida(n); ok(r.vio.length > 0 && r.vio.every(x => x === TODOS), n + ' reparte con el equipo completo → ' + JSON.stringify(r.vio)); }
for (const [n, sync] of [['cronAlertaLimpiezas13'], ['cronRecordatorio19'], ['cronVerificarCheckouts', { ok: false, error: 'x' }]]) { const r = corrida(n, sync); ok(r.correos.some(x => x.includes('dos' + T)), n + ' encuentra a quien está en la segunda parte → ' + JSON.stringify(r.correos)); }
const en3 = quien => corrida('cronProgramar18', undefined, Object.assign({}, PARTIDO, { vendors_n: 1, vendors: [Object.assign({ avisoDias: 3 }, FICHAS[0]), FICHAS[1]], schedules: [Object.assign(de(quien + T), { fecha: c0.SCHED.shift(HOY, 3), origen: 'manual' })] })).tipos.includes('programacionAnticipada');
ok(en3('vieja') && en3('nueva') && !en3('leo'), 'el aviso de tres días también reconoce el correo anterior, y solo para quien lo pide');

console.log(bien + ' bien'); process.exitCode = fallo;
