/* Prueba de la salida real (apps-script/salidareal.js) con dobles: sin internet ni Google. Apartamentos, personas y horas
   son inventados. Entra por route, como en internet, con la sesión y la llave del robot de mentira. Revisa:
   1. la tabla del spec, señal por señal, y cuál le gana a cuál en cualquier orden;
   2. la hora de salida: 11:00, la de la reserva si es más tarde y la aprobada, y el minuto exacto en que cambia;
   3. apagada no lee ni guarda; en ensayo guarda y solo la ven el administrador principal y el robot; encendida, cada papel lo suyo;
   4. quién puede mandar cada señal, y lo que se rechaza;
   5. lo que sale: apartamento, estado, texto fijo y hora; nadie recibe un aviso;
   6. la hoja: una fila por apartamento y día, nada de lo dicho se borra, lo repetido no se suma, y a los 60 días se limpia.
   7. la pantalla «La ruta»: a quién le sale, encenderla con una sola persona y lo que se tocó sin señal.
   node .github/salida-real.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const HOY = '2026-12-30', gt = (h, f) => Date.parse((f || HOY) + 'T' + h + ':00-06:00');
const A = 'Z10 - Ejemplo - 101', B = 'Z10 - Ejemplo - 102', C = 'Z13 - Prueba - 5';

function hoja(filas) {
  const h = { filas, borradas: 0 };
  h.api = { getDataRange: () => ({ getValues: () => h.filas.map(f => f.slice()) }), appendRow: f => { h.filas.push(f.slice()); }, setFrozenRows() {},
    getRange: (r, c) => ({ setValue: v => { h.filas[r - 1][c - 1] = v; } }), deleteRows: (r, n) => { h.filas.splice(r - 1, n); h.borradas += n; } };
  return h;
}
function caja(modo, o) {
  o = o || {};
  const S = { ahora: gt('09:00'), props: {}, hojas: {}, avisos: 0, candado: 0, sueltos: 0, cfg: 0, lecturas: 0 };
  if (modo) S.props.EPI_SALIDA_REAL = modo;
  S.props.EPI_SALIDA_HORAS = JSON.stringify({ [HOY + '|z10ejemplo102']: '13:00' });
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(S.ahora); } static now() { return S.ahora; } }
  const fmt = (d, tz, f) => { const g = new Date(d.getTime() - 6 * 3600000).toISOString(); return f === 'HH:mm' ? g.slice(11, 16) : f === 'yyyy-MM-dd' ? g.slice(0, 10) : g.slice(0, 16).replace('T', ' '); };
  const ctx = {
    console: { log() {}, warn() {}, error() {} }, JSON, Date: D, Math, String, Number, Object, Array, RegExp, isNaN, parseInt, parseFloat, isFinite, encodeURIComponent,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'EPI_SALIDA_REAL' && S.lecturas++, k in S.props ? S.props[k] : null), setProperty: (k, v) => { S.props[k] = String(v); }, deleteProperty: k => { delete S.props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, getAll: () => ({}), put() {}, putAll() {}, remove() {} }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (o.ocupado) throw new Error('ocupado'); S.candado++; }, tryLock: () => true, releaseLock: () => { S.sueltos++; } }), getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: fmt, sleep() {} }, Session: { getScriptTimeZone: () => 'GMT-6' },
    SpreadsheetApp: { flush() {}, openById: () => ({ getSheetByName: n => (S.hojas[n] ? S.hojas[n].api : null), insertSheet: n => (S.hojas[n] = hoja([])).api }) },
    ContentService: { createTextOutput: t => ({ setMimeType: () => t }), MimeType: { JSON: 'json', TEXT: 'text' } }, ScriptApp: { getProjectTriggers: () => [] },
    GmailApp: { sendEmail() { S.avisos++; } }, MailApp: { sendEmail() { S.avisos++; } }, UrlFetchApp: { fetch() { S.avisos++; throw new Error('sin red'); } }
  };
  vm.createContext(ctx);
  fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort().forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f }));
  const cfg = {
    vendors: [{ id: 'v1', email: 'ana@prueba.test', active: true, tipo: 'interno', categoria: 'Limpieza' }, { id: 'v2', email: 'luz@prueba.test', active: true, tipo: 'interno', categoria: 'Limpieza' },
      { id: 'v3', email: 'sup@prueba.test', active: true, isSupervisor: true }, { id: 'v4', email: 'adm@prueba.test', active: true, isAdmin: true }, { id: 'v5', email: 'jefe@prueba.test', active: true, isAdmin: true, adminPrincipal: true }].concat(o.vendors || []),
    reservas: [{ id: 'r1', propiedad: A, checkIn: '2026-12-27', checkOut: HOY }, { id: 'r2', propiedad: B, checkIn: '2026-12-28', checkOut: HOY }, { id: 'r3', propiedad: C, checkIn: '2026-12-29', checkOut: '2026-12-31' }],
    schedules: [{ id: 's1', fecha: HOY, propiedad: A, vendorId: 'v1', vendorEmail: 'ana@prueba.test', tipo: 'Limpieza', estado: 'confirmada' },
      { id: 's2', fecha: HOY, propiedad: B, vendorId: 'v2', vendorEmail: 'luz@prueba.test', tipo: 'Limpieza', estado: 'confirmada' }].concat(o.schedules || [])
  };
  ctx.getConfig = () => { S.cfg++; return JSON.parse(JSON.stringify(cfg)); };
  ctx.sesionDe_ = p => (p.session ? { email: p.session + '@prueba.test', user_id: p.session, apps: p.session === 'ajeno' ? {} : { epi: (o.papeles || {})[p.session] || 'x' } } : null);
  ctx.esRobot_ = p => p.robot === 'robot-de-mentira';
  ctx.registrarAcceso_ = () => {}; ctx.accesosDiag_ = ctx.cupoDiag_ = ctx.loginSecretoDiag_ = () => null; ctx.exigirSesion_ = () => null; ctx.trasladoEntregar_ = () => null; ctx.epiTrasladoDiag_ = () => null;
  ctx.pushEpi_ = () => { S.avisos++; return { ok: true }; };
  const pide = (quien, cuerpo) => { const j = JSON.parse(ctx.route({ postData: { contents: JSON.stringify(Object.assign(quien === 'robot' ? { robot: 'robot-de-mentira' } : quien ? { session: quien } : {}, cuerpo)) } })); return j.ok ? j.data : { ok: false, error: 'ruta: ' + j.error }; };
  return { ctx, S, pide, anota: (q, senal, x) => pide(q, Object.assign({ action: 'salidaRealAnotar', propiedad: A, senal }, x || {})), lee: (q, x) => pide(q, Object.assign({ action: 'salidaReal' }, x || {})),
    filas: () => (S.hojas.SalidaReal ? S.hojas.SalidaReal.filas.slice(1) : []) };
}
const ver = (r, prop) => (r.salidas || []).filter(x => x.propiedad === prop)[0] || {};

/* 1 · la tabla */
(() => {
  const R = caja('1').ctx.srResolver_;
  const est = (lista, ahora) => { const r = R({ fecha: HOY, hora: '11:00', senales: lista.map(x => ({ que: x[0], ts: gt(x[1]) })), ahora: gt(ahora || '10:59') }); return r.estado + (r.de ? ':' + r.de : ''); };
  const casos = [
    ['nadie dijo nada y no es su hora', [], '10:59', 'por_salir'], ['pasó su hora sin otra señal', [], '11:00', 'debio_salir'],
    ['el huésped escribió que ya salió', [['salio', '08:05']], '', 'ya_salio:huesped'], ['lo avisó recepción', [['recepcion', '08:05']], '', 'ya_salio:recepcion'], ['lo confirmó el equipo', [['vacio', '08:05']], '', 'ya_salio:equipo'],
    ['«ya salió» sigue igual después de la hora', [['salio', '08:05']], '15:00', 'ya_salio:huesped'],
    ['«hay alguien» le gana a la hora', [['hay_alguien', '10:30']], '12:00', 'hay_huesped:equipo'], ['«hay alguien» le gana al mensaje de antes', [['salio', '08:00'], ['hay_alguien', '08:30']], '', 'hay_huesped:equipo'],
    ['«hay alguien» le gana al mensaje de después', [['hay_alguien', '08:30'], ['salio', '08:40']], '', 'hay_huesped:equipo'], ['después de «hay alguien», recepción sí lo cambia', [['hay_alguien', '08:30'], ['recepcion', '08:50']], '', 'ya_salio:recepcion'],
    ['después de «hay alguien», el equipo lo confirma vacío', [['hay_alguien', '08:30'], ['vacio', '09:00']], '', 'ya_salio:equipo'],
    ['entre dos «ya salió» gana la más fuerte', [['salio', '08:00'], ['recepcion', '08:10'], ['vacio', '09:00']], '', 'ya_salio:equipo'], ['también si la más fuerte llegó primero', [['vacio', '08:00'], ['salio', '09:00']], '', 'ya_salio:equipo'],
    ['el huésped se corrige', [['salio', '08:00'], ['adentro', '08:05']], '', 'hay_huesped:huesped'], ['el huésped escribe que sigue adentro aunque recepción dijo que salió', [['recepcion', '08:00'], ['adentro', '08:05']], '', 'hay_huesped:huesped'],
    ['y luego sí sale', [['salio', '08:00'], ['adentro', '08:05'], ['salio', '09:00']], '', 'ya_salio:huesped'], ['«sigo adentro» de antes de su hora, pasada la hora, es una suposición', [['salio', '08:00'], ['adentro', '08:05']], '11:00', 'debio_salir'],
    ['«sigo adentro» de después de su hora le gana a la hora', [['salio', '10:00'], ['adentro', '11:20']], '12:00', 'hay_huesped:huesped'], ['lo que vio el equipo no lo suelta un mensaje de «sigo adentro»', [['hay_alguien', '08:00'], ['adentro', '08:05'], ['salio', '08:20']], '', 'hay_huesped:equipo'],
    ['el orden de llegada no importa, importa la hora', [['adentro', '08:05'], ['salio', '08:00']], '', 'hay_huesped:huesped']
  ];
  casos.forEach(c => ok(est(c[1], c[2] || '10:59') === c[3], c[0] + ' → ' + c[3] + (est(c[1], c[2] || '10:59') === c[3] ? '' : ' (salió ' + est(c[1], c[2] || '10:59') + ')')));
})();

/* 2 · la hora de salida */
(() => {
  const c = caja('1'), h = c.ctx.srHoraDeReserva_;
  ok(h({ check_out: '2026-12-30T14:00:00-06:00' }) === '14:00' && h({ check_out: '2026-12-30T20:00:00Z' }) === '14:00' && h({ check_out: '2026-12-30T14:00:00' }) === '14:00', 'la hora de la reserva se lee en hora de Guatemala, con o sin zona');
  ok(!h({ check_out: '2026-12-30T11:00:00-06:00' }) && !h({ check_out: '2026-12-30T09:00:00-06:00' }) && !h({ departure_date: '2026-12-30' }) && !h({ check_out: '2026-12-30T23:30:00-06:00' }) && !h(null), 'la de siempre, una más temprana, sin hora o absurda no cuentan');
  c.S.ahora = gt('12:00');
  ok(ver(c.lee('jefe'), A).estado === 'debio_salir' && ver(c.lee('jefe'), B).estado === 'por_salir', 'a las 12:00 debió salir el de las 11:00 y no el de las 13:00');
  ok(c.anota('adm', 'hora', { hora: '15:00' }).ok && ver(c.lee('jefe'), A).estado === 'por_salir' && ver(c.lee('jefe'), A).hora === '15:00', 'con salida tarde aprobada cuenta la hora aprobada');
  c.S.ahora = gt('15:00'); ok(ver(c.lee('jefe'), A).estado === 'debio_salir', 'y al llegar esa hora, debió salir');
  ok(c.anota('adm', 'hora', { propiedad: C, fecha: '2026-12-31', hora: '14:00' }).ok, 'la hora se puede aprobar desde antes');
  ['25:00', '3pm', '', null, '21:30', { a: 1 }].forEach(x => ok(c.anota('adm', 'hora', { hora: x }).error === 'hora', 'hora que no vale: ' + JSON.stringify(x)));
  ok(c.anota('adm', 'hora', { fecha: '2026-12-29', hora: '14:00' }).error === 'fecha', 'la hora de un día pasado no se cambia');
})();

/* 2b · la sincronización de reservas solo anota la hora tarde, y solo con el interruptor puesto */
(() => {
  const trae = modo => { const c = caja(modo), g = {};
    c.S.props.HOSPITABLE_TOKEN = 'x'; c.ctx.fetchHospitableListings_ = () => ({ ok: true, data: [{ id: 'p1', name: A, bedrooms: 1 }, { id: 'p2', name: B, bedrooms: 1 }] }); c.ctx.resLecturaDudosa_ = () => '';
    c.ctx.resPagina_ = () => ({ data: [{ id: 'r1', status: 'accepted', property_id: 'p1', arrival_date: '2026-12-27', departure_date: HOY, check_out: HOY + 'T11:00:00-06:00' }, { id: 'r2', status: 'accepted', property_id: 'p2', arrival_date: '2026-12-27', departure_date: HOY, check_out: HOY + 'T13:00:00-06:00' }] });
    c.ctx.saveConfig = (k, v) => { g[k] = v; }; delete c.S.props.EPI_SALIDA_HORAS; const r = c.ctx.syncReservas(21); return { r, reservas: g.reservas || [], horas: c.S.props.EPI_SALIDA_HORAS }; };
  const e = trae('ensayo'), n = trae(null);
  ok(e.horas === JSON.stringify({ [HOY + '|z10ejemplo102']: '13:00' }), 'con el interruptor, la sincronización apunta solo la hora de quien sale más tarde');
  ok(n.r.ok && n.horas === undefined, 'apagada, no apunta ninguna');
  ok(e.reservas.length === 2 && JSON.stringify(e.reservas) === JSON.stringify(n.reservas) && !/13:00/.test(JSON.stringify(e.reservas)), 'la copia de reservas queda igual que siempre, encendida o apagada');
})();

/* 3 · el interruptor y quién ve qué */
(() => {
  [null, '0', 'si', 'true'].forEach(v => { const c = caja(v); ok(c.lee('robot').error === 'apagado' && c.anota('robot', 'salio').error === 'apagado' && !c.S.cfg && !c.S.hojas.SalidaReal, 'apagada (' + v + '): no lee la configuración ni crea la hoja'); });
  const e = caja('ensayo');
  ok(e.anota('robot', 'salio').modo === 'ensayo' && e.filas().length === 1, 'en ensayo guarda la señal');
  ok(e.lee('robot').ok && e.lee('jefe').salidas.length === 2, 'en ensayo la ven el robot y el administrador principal');
  ['ana', 'sup', 'adm'].forEach(q => ok(e.lee(q).error === 'apagado' && e.anota(q, 'vacio').error === 'apagado', 'en ensayo no existe para ' + q));
  const c = caja('1', { schedules: [{ id: 's3', fecha: HOY, propiedad: B, vendorId: 'v1', tipo: 'Limpieza', estado: 'cancelada' }, { id: 's4', fecha: HOY, propiedad: B, vendorId: 'v1', tipo: 'Limpieza', estado: 'tentativa' }, { id: 's5', fecha: HOY, propiedad: B, vendorId: 'v1', tipo: 'Mantenimiento', estado: 'confirmada' }] });
  ok(c.lee('ana').salidas.map(x => x.propiedad).join() === A, 'el equipo ve solo su ruta: ni la cancelada, ni la tentativa, ni un mantenimiento');
  ok(c.lee('sup').salidas.length === 2 && c.lee('adm').salidas.length === 2, 'supervisión y administración ven las salidas de hoy');
  ok(c.lee('').ok === false && c.lee('ajeno').ok === false && !c.lee('').salidas && !c.lee('ajeno').salidas, 'sin sesión, o con una cuenta que no es de Epi, nada');
  ok(c.lee('jefe', { fecha: '2026-12-31' }).salidas.map(x => x.propiedad).join() === C && c.lee('jefe', { fecha: 'mañana' }).error === 'fecha' && c.lee('jefe', { fecha: '2026-99-99' }).error === 'fecha', 'otro día se lee por su fecha; una mala se rechaza');
})();

/* 3b · una ficha inactiva no lee ni anota, aunque su cuenta conserve un papel */
(() => {
  const papeles = { eva: 'x', rita: 'supervisor', olga: 'admin_secundario', vera: 'admin_principal', nora: 'supervisor', sara: 'supervisor', noti: 'supervisor', activa: 'supervisor' };
  const vendors = ['eva', 'rita', 'olga', 'vera'].map((n, i) => ({ id: 'b' + i, email: n + '@prueba.test', active: false, tipo: 'interno', categoria: 'Limpieza', isSupervisor: true }))
    .concat([{ id: 'b8', email: 'nora.otro@prueba.test', prevEmails: ['nora@prueba.test'], active: false }, { id: 'b9', email: 'sara.antes@prueba.test', active: false }, { id: 'b12', email: 'otra@prueba.test', notifEmail: 'noti@prueba.test', active: false }, { id: 'b13', email: 'otra2@prueba.test', notifEmail: 'activa@prueba.test', active: false }, { id: 'b10', email: 'activa@prueba.test', active: false }, { id: 'b11', email: 'activa@prueba.test', active: true }]);
  const c = caja('1', { papeles, vendors, schedules: [{ id: 's9', fecha: HOY, propiedad: A, vendorId: 'b0', vendorEmail: 'eva@prueba.test', tipo: 'Limpieza', estado: 'confirmada' }] });
  c.S.props.EPI_FICHA_sara = 'b9|sara.antes@prueba.test';
  ['eva', 'rita', 'olga', 'vera', 'nora', 'sara', 'noti'].forEach(q => { const l = c.lee(q); ok(l.ok === false && !l.salidas && ['vacio', 'recepcion', 'hora'].every(s => c.anota(q, s, { hora: '14:00' }).ok === false), 'ficha inactiva con papel «' + papeles[q] + '»: no lee ni anota (' + q + ')'); });
  ok(!c.filas().length, 'y no quedó nada guardado');
  ok(c.lee('activa').ok && c.lee('sup').ok && c.lee('robot').ok, 'quien tiene una ficha activa sigue igual, también si tiene otra de baja');
})();

/* 4 · quién dice qué */
(() => {
  const c = caja('1');
  ['ana', 'sup', 'adm', 'jefe'].forEach(q => ok(c.anota(q, 'salio').error === 'permiso' && c.anota(q, 'adentro').error === 'permiso', 'lo que escribió el huésped solo lo manda el Hub, no ' + q));
  ok(c.anota('ana', 'recepcion').error === 'permiso' && c.anota('sup', 'recepcion').error === 'permiso' && c.anota('ana', 'hora', { hora: '14:00' }).error === 'permiso', 'ni recepción ni la hora las pone el equipo');
  ok(c.anota('robot', 'vacio').error === 'permiso' && c.anota('robot', 'hay_alguien').error === 'permiso', 'el robot no puede decir lo que solo ve una persona ahí');
  ok(c.anota('luz', 'vacio').error === 'permiso' && c.anota('ajeno', 'vacio').ok === false && c.anota('', 'vacio').ok === false, 'quien no tiene esa limpieza no la marca');
  ok(!c.filas().length, 'nada de lo rechazado se guardó');
  ok(c.anota('ana', 'hay_alguien').salida.estado === 'hay_huesped' && c.anota('ana', 'vacio').salida.texto === 'Lo confirmó el equipo', 'quien tiene la limpieza dice «todavía hay alguien» y después «está vacío»');
  ok(c.anota('robot', 'salio', { propiedad: C }).error === 'sin_salida' && c.anota('robot', 'salio', { propiedad: 'Z99 - Nada - 1' }).error === 'sin_salida', 'un apartamento que no sale hoy se rechaza');
  ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'].forEach(x => ok(c.anota('robot', 'salio', { propiedad: x }).error === 'sin_salida' && c.anota('sup', 'vacio', { propiedad: x }).error === 'sin_salida' && c.anota('ana', 'vacio', { propiedad: x }).error === 'permiso', 'un nombre que no es de un apartamento se rechaza: ' + x));
  ok(c.filas().length === 1, 'y no se guarda nada con ese nombre');
  ok(c.anota('robot', 'salio', { propiedad: C, fecha: '2026-12-31' }).error === 'fecha' && c.anota('robot', 'salio', { ts: gt('23:00', '2026-12-29') }).error === 'fecha' && c.anota('robot', 'salio', { ts: gt('10:00') }).error === 'fecha', 'ni otro día, ni un mensaje de ayer, ni uno del futuro');
  ['', 'constructor', '__proto__', null, ['salio']].forEach(x => ok(c.anota('robot', x).error === 'senal', 'señal que no existe: ' + JSON.stringify(x)));
  ok(caja('1', { ocupado: true }).anota('robot', 'salio').error === 'ocupado', 'sin candado responde «ocupado» y no escribe');
})();

/* 5 · lo que sale */
(() => {
  const c = caja('1');
  const r = c.anota('robot', 'salio', { ts: gt('08:05'), propiedad: 'z10-ejemplo-101', huesped: 'Nombre Inventado', mensaje: 'texto inventado', codigo: 'X1' });
  ok(r.ok && r.cambio && r.salida.propiedad === A && r.salida.hora === '08:05' && r.salida.texto === 'El huésped escribió que ya salió: toca antes de entrar' && !/libre|vacío/i.test(JSON.stringify(r)), 'la señal lleva la hora en que lo escribió y el nombre del apartamento de siempre');
  ok(!/Inventado|inventado|X1/.test(JSON.stringify(c.filas())), 'lo que venga de más (nombre, mensaje, código) no se guarda');
  c.anota('ana', 'vacio');
  ok(c.lee('ana').salidas.concat(c.lee('robot').salidas).every(x => Object.keys(x).join() === 'propiedad,estado,texto,hora') && !/v1|prueba\.test/.test(JSON.stringify(c.lee('jefe'))), 'sale solo el apartamento, el estado, su texto y la hora: tampoco quién del equipo lo dijo');
  ok(c.S.avisos === 0, 'nadie recibe un correo ni un aviso');
})();

/* 6 · la hoja */
(() => {
  const c = caja('1');
  c.anota('robot', 'salio', { ts: gt('08:05') });
  ok(c.anota('robot', 'salio', { ts: gt('08:05') }).ya && JSON.parse(c.filas()[0][1]).senales.length === 1, 'la misma señal repetida no se suma');
  const v = caja('1'); v.anota('robot', 'salio', { ts: gt('08:05') }); v.anota('robot', 'salio', { ts: gt('08:50') }); v.anota('robot', 'adentro', { ts: gt('08:20') });
  ok(ver(v.lee('jefe'), A).estado === 'ya_salio' && ver(v.lee('jefe'), A).hora === '08:50', 'lo que escribió el huésped puede llegar en otro orden: manda la hora de cada mensaje');
  c.anota('robot', 'adentro', { ts: gt('08:40') }); c.anota('ana', 'hay_alguien'); c.S.ahora = gt('10:00'); c.anota('adm', 'recepcion');
  ok(c.anota('robot', 'salio', { ts: gt('08:05') }).ya, 'una señal vieja que el Hub repite tarde tampoco se suma');
  ok(c.filas().length === 1 && JSON.parse(c.filas()[0][1]).senales.map(s => s.que).join() === 'salio,adentro,hay_alguien,recepcion', 'una fila por apartamento y día, con todo lo que se dijo');
  ok(c.S.candado === c.S.sueltos && c.S.candado > 0, 'el candado siempre se suelta');
  const t = caja('1'); for (let i = 0; i < 130; i++) { t.S.ahora += 1000; t.anota('ana', i % 2 ? 'vacio' : 'hay_alguien'); }
  ok(JSON.parse(t.filas()[0][1]).senales.length === 100 && t.anota('robot', 'salio', { ts: gt('09:00') }).ok && t.anota('adm', 'recepcion').ok, 'tocar muchas veces tiene tope y no deja sin lugar a los demás');
  const g = caja('1'); for (let i = 0; i < 130; i++) g.anota('robot', i % 2 ? 'salio' : 'adentro', { ts: gt('07:00') + i * 1000 });
  const ss = JSON.parse(g.filas()[0][1]).senales;
  ok(ss.length === 50 && ss[49].ts === gt('07:00') + 129000 && ver(g.lee('jefe'), A).estado === 'ya_salio', 'lo del huésped tiene su propio cupo y conserva lo último');
  for (let i = 0; i < 130; i++) { g.S.ahora += 1000; g.anota('ana', i % 2 ? 'vacio' : 'hay_alguien'); }
  ok(JSON.parse(g.filas()[0][1]).senales.length === 150 && g.anota('adm', 'recepcion').ok && g.anota('robot', 'adentro', { ts: g.S.ahora }).ok, 'y no gasta el del equipo ni el de recepción');
  const f = c.S.hojas.SalidaReal.filas; f.splice(1, 0, ['2026-10-01|z10ejemplo101', '{}'], ['2026-10-02|z10ejemplo101', '{}']);
  c.anota('robot', 'salio', { propiedad: B, ts: gt('09:59') });
  ok(c.S.hojas.SalidaReal.borradas === 2 && c.filas().length === 2 && c.filas()[1][0] === HOY + '|z10ejemplo102', 'lo de hace más de 60 días se limpia y lo de hoy queda');
  const d = caja('1'); d.anota('robot', 'salio', { ts: gt('08:05') }); d.S.hojas.SalidaReal.filas[1][1] = 'roto';
  ok(d.anota('ana', 'vacio').error === 'fila' && d.S.hojas.SalidaReal.filas[1][1] === 'roto' && d.lee('jefe').ok, 'una fila que no se puede leer no se pisa ni tumba la lectura');
})();
/* 7 · la pantalla «La ruta»: a quién le sale, una sola persona y lo que se toca sin señal */
(() => {
  const yo = (c, q) => c.pide(q, { action: 'getConfig' }).yo || {};
  const sale = modo => { const c = caja(modo); return ['ana', 'luz', 'sup', 'adm', 'jefe', 'ajeno'].filter(q => yo(c, q).ruta === 1).join(); };
  ok(sale(null) === '' && sale('0') === '' && sale('si') === '' && sale('solo:') === '', 'apagada, la pantalla no le sale a nadie');
  ok(!('ruta' in yo(caja(null), 'ana')) && yo(caja(null), 'ana').ficha === 'v1', 'y lo que recibe la app al abrir es lo mismo de siempre');
  ok(sale('ensayo') === 'jefe' && sale('1') === 'ana,luz,sup,adm,jefe', 'en ensayo, solo el administrador principal; encendida, el equipo');
  ok(sale('solo:v1') === 'ana,jefe' && sale(' SOLO:V1 ') === 'ana,jefe' && sale('solo:v99') === '', 'con una sola persona, ella y el administrador principal; con un id que no existe, nadie');
  { const w = caja('solo:v99'); ok(['jefe', 'ana', 'robot'].every(q => w.lee(q).error === 'apagado' && w.anota(q, q === 'robot' ? 'salio' : 'vacio').error === 'apagado') && !w.S.hojas.SalidaReal, 'solo:<id que no existe> es apagado para todos: ni lee ni guarda, tampoco el Hub'); }
  { const m = caja('solo:x39', { vendors: Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, email: 'x' + i + '@prueba.test', active: true, tipo: 'interno', categoria: 'Limpieza' })) }); yo(m, 'luz'); ok(m.S.lecturas <= 4, 'con 45 fichas, abrir la app lee el interruptor unas pocas veces, no una por ficha (' + m.S.lecturas + ')'); }
  const c = caja('solo:v1');
  ok(c.lee('ana').modo === 'piloto' && c.anota('ana', 'vacio').ok, 'esa persona lee y anota');
  ['luz', 'sup', 'adm'].forEach(q => ok(c.lee(q).error === 'apagado' && c.anota(q, 'vacio', { propiedad: B }).error === 'apagado', 'para ' + q + ' no existe'));
  ok(c.lee('').ok === false && c.lee('ajeno').ok === false && c.anota('robot', 'salio').ok, 'sin sesión nada, y el Hub sigue anotando');
  const baja = caja('solo:b1', { papeles: { eva: 'x' }, vendors: [{ id: 'b1', email: 'eva@prueba.test', active: false, tipo: 'interno', categoria: 'Limpieza' }] });
  ok(baja.lee('eva').ok === false && !yo(baja, 'eva').ruta && baja.lee('robot').error === 'apagado', 'si esa ficha está inactiva, no la ve');
  ok(caja('1').lee('ana').ruta.join() === 'z10ejemplo101' && !('ruta' in caja('1').lee('robot')), 'la lectura trae los apartamentos de quien pregunta, para notar un cambio de ruta');

  const h = caja('1'); h.S.ahora = gt('10:00');
  ok(h.anota('ana', 'vacio', { hace: 80 * 60000 }).salida.hora === '08:40', 'lo que tocó sin señal lleva la hora en que lo tocó');
  [-1, 'x', 11 * 3600000, {}].forEach(x => ok(h.anota('ana', 'hay_alguien', { hace: x }).error === 'fecha', 'un «hace» que no vale: ' + String(x)));
  ok(h.anota('ana', 'vacio', { ts: gt('07:00') }).ya, 'el equipo no pone la hora: solo cuánto hace');
  const dos = { schedules: [{ id: 's8', fecha: HOY, propiedad: A, vendorId: 'v2', tipo: 'Limpieza profunda', estado: 'confirmada' }] };
  const t = caja('1', dos); t.S.ahora = gt('10:00'); t.anota('ana', 'vacio'); t.anota('luz', 'hay_alguien', { hace: 60 * 60000 });
  ok(ver(t.lee('ana'), A).estado === 'ya_salio' && ver(t.lee('ana'), A).hora === '10:00', 'un «todavía hay alguien» viejo de otra persona, que llega tarde, no tapa el «está vacío» de después');
  t.S.ahora = gt('10:30'); ok(!t.anota('ana', 'hay_alguien').ya && ver(t.lee('ana'), A).estado === 'hay_huesped', 'y uno nuevo sí cuenta, aunque el viejo haya llegado de último');
  ok(t.anota('ana', 'hay_alguien', { hace: 1000 }).ya, 'mandar dos veces lo mismo no lo suma');
  { const v = caja('1'); v.S.ahora = gt('10:00'); v.anota('ana', 'hay_alguien'); v.S.ahora = gt('10:30'); const r = v.anota('ana', 'vacio', { hace: 90 * 60000 }), x = ver(v.lee('ana'), A);
    ok(r.ok && !r.cambio && x.estado === 'hay_huesped' && x.hora === '10:00', 'misma persona, otro aparato: su «está vacío» de las 9:00, guardado sin señal, llega 10:30 y no le gana al «hay alguien» de las 10:00');
    v.S.ahora = gt('10:40'); v.anota('ana', 'vacio'); ok(ver(v.lee('ana'), A).estado === 'ya_salio', 'y si después toca de nuevo «está vacío», eso sí cuenta'); }
  const z = caja('1'); z.S.ahora = gt('10:00') + 20000; z.anota('ana', 'vacio', { hace: 1000 }); z.anota('ana', 'hay_alguien', { hace: 15000 });
  ok(ver(z.lee('ana'), A).estado === 'hay_huesped', 'lo de una misma persona queda en el orden en que lo tocó, aunque la primera haya tardado más en llegar');
})();
process.exit(fallo);
