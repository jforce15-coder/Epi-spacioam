/* El correo automático de la ruta (notificarDia_, apps-script/Código.js) deja fuera los trabajos cancelados y no les cambia
   el estado, igual que el correo que se manda desde la app (enviarRuta, app.jsx). Con dobles y sin red: corre las dos
   funciones de verdad con las mismas filas y compara a quién le sale, qué paradas lleva y cómo quedan las filas.
   Después revisa que solo se confirme lo que salió, de quién es cada trabajo, que las corridas lean el equipo completo,
   que un correo que comparten dos fichas no elija a nadie, que el aviso de tres días mire a la persona, que la
   sincronización con Hospitable no le quite nada a un trabajo y que el botón de Programación haga lo mismo que el servidor.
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
const i = jsx.indexOf('function emailKey('), j = jsx.indexOf('function repMatchesVendor(', i);
if (i < 0 || j < 0) throw new Error('app.jsx cambió: no encuentro schedMatchesVendor');
function app(filas, solo, fichas, o) {   // o: { auto: false } es el botón; { falla: correo } es un correo que no se pudo armar
  o = o || {}; const correos = [], dijo = [], nada = () => {}, equipo = copia(fichas || EQUIPO), cx = vm.createContext({ schedules: copia(filas), vendors: equipo, tecs: equipo.filter(x => x.active !== false), hoy: 'hoy', SCHED: w.cx.SCHED, codigos: {}, codigoVigente: () => '', vendorDisplay: v => v.name, fmtDate: f => f, schedDiaNombre: () => '',
    aviso: m => dijo.push(m), bitacora: (t, m) => dijo.push(m), setTocados: nada, setTecCambio: nada, notifyTemplate: (to, tipo, d) => { if (to[0] === o.falla) throw new Error('x'); correos.push({ a: to[0], total: d.total, paradas: d.paradas.map(x => x.propiedad) }); } });
  vm.runInContext(jsx.slice(i, j) + jsx.slice(a, b), cx);
  const r = cx.enviarRuta(F, { soloEmails: solo, auto: o.auto !== false });
  const lista = r ? copia(r.lista) : copia(filas);
  return { n: r ? r.tecnicos : 0, correos: copia(correos), filas: lista, hechas: lista.filter(x => x.notificadoEn).map(x => x.id), dijo: dijo.join(' | '), fichaDe: cx.fichaDe };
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
const cxa = vm.createContext({});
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

/* ── Con el id de una ficha y el correo de otra, las dos activas: manda el id ── */
const pares = c => c.map(x => [x.a, x.paradas]);
for (const [f, a] of [[de('leo' + T, 'v1'), 'nueva' + T], [de('nueva' + T, 'v2'), 'avisos' + T]]) {
  const r = manda([f], { fichas: FICHAS }), p = app([f], undefined, FICHAS);
  ok(igual(r.correos, [[a, ['Casa x']]]) && igual(pares(p.correos), r.correos), 'un trabajo con el id de una ficha y el correo de otra le sale a la del id, en el servidor y en la app → ' + JSON.stringify(r.correos));
}

/* ── Un correo anterior o de avisos que comparten dos fichas activas: no se elige a nadie ── */
const PAR = [{ id: 'p1', email: 'uno' + T, prevEmails: ['comun' + T], name: 'Uno', active: true }, { id: 'p2', email: 'dos' + T, notifEmail: 'comun' + T, prevEmails: ['antes' + T], name: 'Dos', active: true }, { id: 'p3', email: 'tres' + T, prevEmails: ['antes' + T], name: 'Tres', active: false }];
for (const [que, f] of [['sin id', de('comun' + T)], ['con un id que no es de nadie', de('comun' + T, 'p9')]]) {
  const r = manda([f, Object.assign(de('uno' + T), { id: 'y', propiedad: 'Casa y' })], { fichas: PAR });
  ok(igual(r.correos, [['uno' + T, ['Casa y']]]) && igual(r.hechas, ['y']) && igual(r.hoja[0], f) && /comun@\S+ es el anterior o el de avisos de más de una ficha activa \(1 parada/.test(r.bit),
    'un trabajo ' + que + ' con un correo que comparten dos fichas activas no le sale a ninguna, queda como estaba y la Bitácora lo dice → ' + JSON.stringify(r.correos));
}
ok(igual(manda([de('comun' + T, 'p2')], { fichas: PAR }).correos, [['comun' + T, ['Casa x']]]) && igual(manda([de('antes' + T)], { fichas: PAR }).correos, [['comun' + T, ['Casa x']]]),
  'con el id de una de las dos, o si la otra ficha está inactiva, le sale a la que queda');
ok(manda([de('comun' + T)], { fichas: [PAR[0], Object.assign({}, PAR[1], { active: false })] }).n === 1 && !/más de una/.test(manda([de('nadie' + T)], { fichas: PAR }).bit), 'con una sola ficha activa detrás del correo sigue saliendo, y un correo de nadie se anota como antes');

/* ── El aviso de tres días mira a la persona del trabajo, no al correo que quedó escrito ── */
const cruzado = de('leo' + T, 'v1'), a3 = solo => manda([cruzado], { fichas: FICHAS, tipo: 'programacionAnticipada', solo });
ok(a3(['leo' + T]).n === 0 && !a3(['leo' + T]).hechas.length, 'un trabajo de otra persona con el correo de alguien del grupo de tres días no sale adelantado');
ok(igual(a3(['nueva' + T]).correos, [['nueva' + T, ['Casa x']]]) && a3(['nueva' + T, 'leo' + T]).n === 1, 'y sí sale cuando su persona está en el grupo');
ok(/no hay técnico con el correo nadie@/.test(manda([de('nadie' + T)], { fichas: FICHAS, tipo: 'programacionAnticipada', solo: ['nadie' + T] }).bit), 'sin ficha, el adelanto dirigido a ese correo se sigue anotando en la Bitácora');

/* ── La sincronización con Hospitable deja en cada trabajo su persona, su estado y su cancelación ── */
const SUYO = ['vendorId', 'vendorEmail', 'estado', 'notificadoEn', 'estadoPrev', 'canceladaEn', 'canceladaHora', 'canceladaPor', 'motivoCancel', 'cancelMotivo', 'cancelPaga', 'cancelMonto'];
const HOSP = [fila('hosp_1', 'ana', Object.assign({ vendorId: 'ana', canceladaEn: '2027-01-01', canceladaHora: '10:00', cancelMotivo: 'se movió' }, baja)), fila('hosp_2', 'leo', { estado: 'confirmada', notificadoEn: '2027-01-01' }),
  fila('hosp_3', 'ana'), fila('hosp_4', 'eva', { vendorId: 'eva', estado: 'cancelada', estadoPrev: 'tentativa', canceladaPor: 'sistema', motivoCancel: 'ya no está', cancelPaga: false }), fila('M1', 'eva')];
function sincroniza(enHoja, llegan) {
  let g = null; Object.assign(w.cx, { syncHospitable: () => ({ schedules: llegan.map(id => ({ id, fecha: F, hora: '', propiedad: 'Casa ' + id, vendorId: '', vendorRaw: '', tipo: 'Limpieza', codigoAcceso: '', notas: '', hospId: id.slice(5) })) }),
    getConfig: () => copia({ schedules: enHoja }), schedGuardar_: l => { g = copia(l); } });
  w.cx.cronSyncHospitable(); return g || [];
}
const tras = sincroniza(HOSP, ['hosp_1', 'hosp_2', 'hosp_3', 'hosp_4', 'hosp_9']), sale = manda(tras), era = id => HOSP.find(x => x.id === id), es = id => tras.find(x => x.id === id) || {};
ok(['hosp_1', 'hosp_2', 'hosp_3', 'hosp_4'].every(id => SUYO.every(k => igual(es(id)[k], era(id)[k]) || (era(id)[k] === undefined && es(id)[k] === ''))), 'al sincronizar con Hospitable cada trabajo conserva su persona, su estado, su aviso y los datos de su cancelación');
ok(igual(es('M1'), era('M1')) && tras.length === 6 && es('hosp_9').estado === undefined && !es('hosp_9').vendorEmail && !es('hosp_9').notificadoEn, 'lo hecho a mano no cambia y una tarea nueva de Hospitable llega sin persona ni estado');
ok(igual(sale.correos, [['eva' + T, ['Casa M1']], ['leo' + T, ['Casa hosp_2']], ['ana' + T, ['Casa hosp_3']]]) && !/hosp_[14]/.test(JSON.stringify(sale.correos)), 'después de sincronizar, la ruta no lleva lo que estaba cancelado → ' + JSON.stringify(sale.correos));
ok(igual(sincroniza(tras, ['hosp_1', 'hosp_2', 'hosp_3', 'hosp_4', 'hosp_9']), tras), 'sincronizar otra vez no cambia nada');

/* ── El botón de Programación: la misma persona que el servidor y solo se confirma lo que salió ── */
const TODAS = FICHAS.concat(PAR), otras = [];
for (const e of ['', ' ', undefined, 'nueva' + T, 'VIEJA' + T + ' ', 'leo' + T, 'avisos' + T, 'baja' + T, 'nadie' + T, 'comun' + T, 'antes' + T, 'uno' + T]) for (const id of [undefined, '', 'v1', ' v2 ', 'v3', 'v9', 'p1', 'p3']) {
  const f = de(e, id), fa = app([], undefined, TODAS).fichaDe, s = w.cx.fichaDe_(f, TODAS), p = fa ? fa(f, TODAS) : undefined;
  if (p === undefined || (s && s.id) !== (p && p.id)) otras.push(JSON.stringify([e, id]));
}
ok(!otras.length, 'la app y el servidor encuentran la misma ficha para cada trabajo' + (otras.length ? ' → ' + otras.length + ' distintas' : ''));
const pon = (id, f) => Object.assign(f, { id, propiedad: 'Casa ' + id });
const VARIAS = [pon('a', de('vieja' + T)), pon('b', de('', 'v1')), pon('c', de(' Leo@prueba.test\n')), pon('d', de('nadie' + T)), pon('e', de('baja' + T)), pon('f', de('', '')), pon('g', de('comun' + T)), pon('h', de('otra' + T, 'p1'))];
const sv = manda(VARIAS, { fichas: TODAS }), ap = app(VARIAS, undefined, TODAS, { auto: false });
ok(igual(sv.correos, [['nueva' + T, ['Casa a', 'Casa b']], ['avisos' + T, ['Casa c']], ['uno' + T, ['Casa h']]]) && igual(pares(ap.correos), sv.correos) && ap.n === sv.n, 'el botón le manda a cada persona lo mismo que el servidor, con correo anterior, con id o con espacios → ' + JSON.stringify(pares(ap.correos)));
ok(igual(ap.hechas, ['a', 'b', 'c', 'h']) && igual(ap.hechas, sv.hechas) && VARIAS.every(x => ap.hechas.includes(x.id) || igual(ap.filas.find(y => y.id === x.id), x)), 'el botón confirma solo lo que mandó; lo demás queda como estaba → ' + JSON.stringify(ap.hechas));
ok(/4 trabajos sin enviar/.test(ap.dijo) && !/sin enviar/.test(app(FILAS, undefined, undefined, { auto: false }).dijo), 'y dice cuántos trabajos quedaron sin enviar, solo si quedó alguno');
const uno = app(VARIAS, ['vieja' + T], TODAS), nadie = app(VARIAS, ['nadie' + T, 'comun' + T, 'baja' + T], TODAS);
ok(igual(pares(uno.correos), [['nueva' + T, ['Casa a', 'Casa b']]]) && igual(uno.hechas, ['a', 'b']) && !nadie.correos.length && !nadie.hechas.length, 'el envío dirigido lleva la ruta completa de esa persona y no confirma la de nadie más');
const roto = app(VARIAS, undefined, TODAS, { falla: 'avisos' + T });
ok(igual(roto.hechas, ['a', 'b', 'h']) && roto.n === 2, 'si un correo no se pudo armar, sus trabajos no quedan confirmados ni se cuenta');

console.log(bien + ' bien'); process.exitCode = fallo;
