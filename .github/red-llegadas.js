/* Prueba de la red de llegadas (apps-script/redllegadas.js) con dobles: sin internet ni Google. Los apartamentos y las
   personas son inventados. Reconstruye lo del 30-dic-2026 y revisa las dos reglas:
   R2 (encendida) · llegada de hoy con la limpieza sin hacer, a la 1:00 pm:
     1. caso B: salida y llegada el mismo día, la limpieza en la ruta de las 11:00 y sin formulario: aviso por
        apartamento (cuál es, la hora de entrada, quién la tiene y qué hacer), solo a los administradores;
     2. salida y llegada hoy y ninguna limpieza en la programación: también se avisa (un mantenimiento no es la limpieza);
     3. no se avisa: apartamento en pausa, reserva cancelada, limpieza ya con formulario, limpieza que canceló una persona;
     4. el aviso no se repite el mismo día, y el corte de siempre (técnico en cero) sigue igual aunque la red falle;
     4b. un apartamento cuenta como avisado solo si el correo salió o el aviso de la app respondió; si no salió nada no
        se marca y queda en la bitácora. Las marcas se escriben con el candado del script. El aviso de la app solo
        dice cuántas llegadas son (sin nombres ni fechas) y el limpiador de pushEpi_ lo deja entero;
   R1 (apagada sin EPI_REPASO_DIAS) · llegada a un apartamento que lleva días vacío:
     5. sin la propiedad (o con 0) no lee ni escribe nada;
     6. caso A: 8 días vacío y una reserva que entra de noche para el día siguiente: repaso TENTATIVO (origen «red», sin
        correo al técnico) y aviso a los administradores, desde la sincronización o desde la revisión de las 6 am cuando
        la corre el activador (con su evento; sin evento, la revisión no llega a la red de llegadas); no se duplica ni se
        repite; las huérfanas no lo tumban;
     7. sin ningún formulario del apartamento no propone nada (solo bitácora); con limpieza reciente, tampoco; con una
        salida de por medio, tampoco; con una copia vieja de las reservas, tampoco;
     8. si la llegada desaparece, el repaso tentativo se da de baja; en la corrida de las 6 pm mira las de mañana.
   node .github/red-llegadas.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };

const UNA_PM = Date.parse('2026-12-30T19:00:00Z');   // 30-dic 1:00 pm en Guatemala
function caja(o) {
  o = o || {};
  const props = Object.assign({}, o.props || {}), log = { guardados: [], bit: [], correos: [], push: [], leidas: 0, hoja: 0, candados: 0, sueltos: 0, repasos: 0 };
  const ahora = o.ahora || UNA_PM;
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(ahora); } static now() { return ahora; } }
  const ctx = {
    console: { log() {}, warn() {}, error() {} }, JSON, Date: D, Math, String, Number, Object, Array, RegExp, isNaN, parseInt, parseFloat, isFinite, encodeURIComponent,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => { if (o.sinCandado) return false; log.candados++; return true; }, releaseLock: () => { log.sueltos++; } }) },
    Utilities: {
      sleep() {}, formatDate: (d, tz, f) => { const g = new Date(d.getTime() - 6 * 3600000).toISOString(); return f === 'yyyy-MM-dd HH:mm' ? g.slice(0, 10) + ' ' + g.slice(11, 16) : g.slice(0, 10); }
    },
    ContentService: { createTextOutput: t => ({ setMimeType: () => t }), MimeType: { JSON: 'json' } },
    ScriptApp: { getProjectTriggers: () => [] }
  };
  vm.createContext(ctx);
  ['Código.js', 'redsalidas.js', 'pushepi.js', 'redllegadas.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f }));
  let cfg = Object.assign({ reservas: [], reservasSync: '', vendors: [TEC, TEC2, ADM], props: [], schedules: [], ausencias: [] }, o.cfg || {});
  ctx.getConfig = () => { log.leidas++; return JSON.parse(JSON.stringify(cfg)); };
  ctx.saveConfig = (k, v) => { cfg[k] = v; return { ok: true }; };
  ctx.schedGuardar_ = (lista, motivo) => { log.guardados.push({ lista, motivo }); cfg.schedules = lista; };
  ctx.bitLog_ = (t, d) => { log.bit.push(t + ': ' + d); };
  ctx.notify = p => { log.correos.push(p); return { sent: o.sinCorreo ? 0 : [].concat(p.to).filter(Boolean).length }; };   // como el de verdad: dice cuántos salieron
  ctx.pushEpi_ = (ids, titulo, texto) => { log.push.push({ ids, titulo, texto }); return o.sinPush ? { ok: false, error: 'sin_llaves' } : { ok: true, enviados: ids.length }; };
  const repasos = ctx.llegRepasos_; ctx.llegRepasos_ = d => { log.repasos++; return repasos(d); };
  ctx.notificarDia_ = () => 0;
  ctx.ratingsGuardados_ = () => ({});
  ctx.reportesRecientes_ = () => [];
  ctx.formulariosDelDia_ = () => (o.formularios || []).map(p => ({ propiedad: p, categoria: 'Limpieza tradicional' }));
  ctx.llegUltimosFormularios_ = () => { log.hoja++; return 'ultimos' in o ? o.ultimos : {}; };
  return { ctx, log, cfg: () => cfg, props };
}

const EVENTO = { triggerUid: 'a1' };   // lo que trae la corrida de un activador
const TEC = { id: 'v1', email: 'tec@x', primerNombre: 'Ana', primerApellido: 'Prueba', active: true, isAdmin: false, tipo: 'interno', categoria: 'Limpieza', zonas: ['Z10', 'Z13'], maxDia: 3 };
const TEC2 = { id: 'v2', email: 'tec2@x', primerNombre: 'Luz', active: true, isAdmin: false, tipo: 'interno', categoria: 'Limpieza', zonas: ['Z10', 'Z13'], maxDia: 3 };
const ADM = { id: 'v0', email: 'adm@x', name: 'Admin', active: true, isAdmin: true };
const res = (prop, ci, co, x) => Object.assign({ id: prop + co, propiedad: prop, checkIn: ci, checkOut: co, habitaciones: 1 }, x || {});
const fila = (id, fecha, prop, x) => Object.assign({ id, fecha, propiedad: prop, vendorId: 'v1', vendorEmail: 'tec@x', tipo: 'Limpieza', hora: '11:00', estado: 'confirmada', origen: 'motor', notificadoEn: '2026-12-29' }, x || {});
const HOY = '2026-12-30', AYER = '2026-12-29', MAN = '2026-12-31';
const B = 'Z13 - Prueba - 101', A = 'Z10 - Ejemplo - 202';

/* 1 · caso B: salida y llegada hoy, limpieza en la ruta de las 11:00, sin formulario a la 1:00 pm */
(() => {
  const reservas = [res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02'), res('Z10 - Hecha - 5', '2026-12-28', HOY), res('Z10 - Hecha - 5', HOY, '2027-01-03')];
  const schedules = [fila('s1', HOY, B), fila('s2', HOY, 'Z10 - Hecha - 5', { vendorId: 'v2', vendorEmail: 'tec2@x' }), fila('s3', HOY, 'Z10 - Otra - 9')];
  const c = caja({ cfg: { reservas, schedules }, formularios: ['Z10 - Hecha - 5', 'Z10 - Otra - 9'] });   // quien tiene la de B ya subió el formulario de su otra limpieza
  const r = c.ctx.cronAlertaLimpiezas13();
  const m = c.log.correos.filter(x => /Llegada de hoy sin limpieza/.test(x.subject))[0];
  ok(r && r.ok && m && m.subject === 'Llegada de hoy sin limpieza: ' + B, 'caso B: a la 1:00 pm sale un aviso con el nombre del apartamento');
  ok(m && m.to.length === 1 && m.to[0] === 'adm@x', 'va solo a los administradores (al técnico no se le escribe)');
  ok(m && m.body.indexOf('• ' + B + ' — el huésped entra hoy a las 3:00 p. m. y su limpieza todavía no tiene formulario. La tiene Ana Prueba. Llámale ahora: si no va a llegar a tiempo, pásala a otra persona en Programación.') >= 0,
    'dice cuál es, que el huésped entra a las 3:00 p. m., quién la tiene y qué hacer');
  ok(m && m.body.indexOf('Hecha') < 0 && !/@/.test(m.body), 'la que ya tiene formulario no sale, y el aviso no lleva correos');
  const pu = c.log.push[0] || { ids: [], texto: '' };
  ok(c.log.push.length === 1 && pu.ids.join() === 'v0' && pu.titulo === 'Llegadas de hoy sin limpieza' && pu.texto === '1 llegada de hoy sigue con la limpieza sin hacer. El detalle está en tu correo y en Programación.',
    'y el aviso de la app va a los administradores: solo cuántas son, sin nombres ni fechas');
  ok(c.ctx.pushEpiCuerpo_('app', ['a'], pu.titulo, pu.texto).contents.es === pu.texto, 'el limpiador de pushEpi_ lo deja entero');
  ok(c.log.candados === 1 && c.log.sueltos === 1 && /z13prueba101/.test(c.props.EPI_LLEG_AVISADAS || ''), 'la marca se escribe con el candado del script, y lo suelta');
  ok(!c.log.correos.some(x => /Corte de la 1:00 pm/.test(x.subject)), 'el corte de siempre no avisa: nadie está en cero formularios (por eso el 30-dic nadie se enteró)');
  const antes = c.log.correos.length;
  c.ctx.cronAlertaLimpiezas13();
  ok(c.log.correos.length === antes && c.log.push.length === 1, 'correr el corte otra vez el mismo día no repite el aviso');
  ok(c.log.guardados.length === 0, 'y la red de la 1:00 pm no toca la programación');
})();

/* 2 · salida y llegada hoy y ninguna limpieza en la programación (ni una fila ese día) */
(() => {
  const reservas = [res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02')];
  const c = caja({ cfg: { reservas, schedules: [] } });
  const r = c.ctx.cronAlertaLimpiezas13();
  ok(r.sinRuta && c.log.correos.length === 1 && /hoy salió otro huésped y no hay ninguna limpieza en la programación\. Asígnala ahora en Programación\./.test(c.log.correos[0].body),
    'salida y llegada hoy sin ninguna limpieza: se avisa aunque el día no tenga ruta');
  const c2 = caja({ cfg: { reservas, schedules: [fila('m1', HOY, B, { tipo: 'Mantenimiento' })] } });
  c2.ctx.cronAlertaLimpiezas13();
  ok(c2.log.correos.some(x => /ninguna limpieza en la programación/.test(x.body)), 'un mantenimiento ese día no cuenta como la limpieza');
  const c3 = caja({ cfg: { reservas, schedules: [fila('t1', HOY, B, { estado: 'tentativa', notificadoEn: '' })] } });
  c3.ctx.cronAlertaLimpiezas13();
  ok(c3.log.correos.some(x => /sigue como tentativa con Ana Prueba: nadie recibió la ruta/.test(x.body)), 'una tentativa sin confirmar se dice como tal');
  const c4 = caja({ cfg: { reservas, schedules: [fila('p1', HOY, B, { vendorId: '', vendorEmail: '' })] } });
  c4.ctx.cronAlertaLimpiezas13();
  ok(c4.log.correos.some(x => /está en la programación sin persona/.test(x.body)), 'una limpieza sin persona se dice como tal');
})();

/* 3 · lo que no se avisa */
(() => {
  const dos = [res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02')];
  const sinAviso = (o, m) => { const c = caja(o); c.ctx.cronAlertaLimpiezas13(); ok(!c.log.correos.some(x => /sin limpieza/.test(x.subject)) && c.log.push.length === 0, m); };
  sinAviso({ cfg: { reservas: dos, schedules: [fila('s1', HOY, B)], props: [{ name: B, pausa: { activa: true } }] } }, 'apartamento en pausa: no se avisa');
  sinAviso({ cfg: { reservas: [dos[0], res(B, HOY, '2027-01-02', { estado: 'cancelada' })], schedules: [fila('s1', HOY, B)] } }, 'reserva cancelada: no se avisa');
  sinAviso({ cfg: { reservas: [dos[0]], schedules: [fila('s1', HOY, B)] } }, 'sin llegada hoy (solo salida): no es de esta red');
  sinAviso({ cfg: { reservas: dos, schedules: [fila('s1', HOY, B)] }, formularios: ['z13-prueba-101'] }, 'limpieza ya con formulario (aunque el nombre venga escrito distinto): no se avisa');
  sinAviso({ cfg: { reservas: dos, schedules: [fila('s1', HOY, B, { estado: 'cancelada', canceladaPor: 'admin' })] } }, 'la limpieza la canceló una persona: ya está decidido');
  sinAviso({ cfg: { reservas: [res(A, HOY, '2027-01-02')], schedules: [] } }, 'llegada sin salida y sin limpieza en la programación: no es de R2 (es de R1, apagada)');
  const c = caja({ cfg: { reservas: dos, schedules: [fila('s1', HOY, B, { estado: 'cancelada', canceladaPor: 'sistema' })] } });
  c.ctx.cronAlertaLimpiezas13();
  ok(c.log.correos.length === 1, 'la baja del sistema no cubre: se avisa');
})();

/* 4 · el corte de siempre sigue igual, también si la red de llegadas falla */
(() => {
  const reservas = [res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02')];
  const c = caja({ cfg: { reservas, schedules: [fila('s1', HOY, B)] } });
  c.ctx.llegCorte13_ = () => { throw new Error('falla de la red'); };
  const r = c.ctx.cronAlertaLimpiezas13();
  ok(r.ok && r.enCero === 1 && c.log.correos.length === 1 && /Corte de la 1:00 pm — 1 técnico sin formulario/.test(c.log.correos[0].subject), 'si la red de llegadas falla, el corte de la 1:00 pm sale igual');
  const c2 = caja({ cfg: { reservas, schedules: [fila('s1', HOY, B)] } });
  c2.ctx.cronAlertaLimpiezas13();
  ok(c2.log.correos.length === 2, 'y con la red sana salen los dos: el del apartamento y el del técnico en cero');
})();

/* 4b · avisado solo si algo salió */
(() => {
  const reservas = [res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02'), res(A, '2026-12-27', HOY), res(A, HOY, '2027-01-02')];
  const cfg = { reservas, schedules: [fila('s1', HOY, B), fila('s2', HOY, A), fila('s3', HOY, 'Z10 - Otra - 9')] }, formularios = ['Z10 - Otra - 9'];
  const avisos = c => c.log.correos.filter(x => /sin limpieza/.test(x.subject)).length;
  const c = caja({ cfg, formularios, sinCorreo: true, sinPush: true });
  const r = c.ctx.llegCorte13_(c.ctx.getConfig(), c.cfg().vendors, HOY);
  ok(r.faltan === 2 && r.avisadas === 0 && !c.props.EPI_LLEG_AVISADAS, 'ni el correo ni el aviso de la app salieron: no se marca como avisado');
  ok(c.log.bit.some(b => /^error: Red de llegadas: el aviso «Llegadas de hoy sin limpieza \(2\)» no salió ni por correo ni por la app/.test(b)), 'y queda anotado en la bitácora');
  c.ctx.llegCorte13_(c.ctx.getConfig(), c.cfg().vendors, HOY);
  ok(avisos(c) === 2, 'la siguiente corrida lo vuelve a intentar');
  const c2 = caja({ cfg, formularios, sinCorreo: true });
  ok(c2.ctx.llegCorte13_(c2.ctx.getConfig(), c2.cfg().vendors, HOY).avisadas === 2 && /z10ejemplo202/.test(c2.props.EPI_LLEG_AVISADAS), 'solo salió el aviso de la app: cuenta como avisado');
  ok(c2.log.push[0].texto === '2 llegadas de hoy siguen con la limpieza sin hacer. El detalle está en tu correo y en Programación.', 'con varias, el aviso de la app dice cuántas');
  const c3 = caja({ cfg, formularios, sinPush: true });
  ok(c3.ctx.llegCorte13_(c3.ctx.getConfig(), c3.cfg().vendors, HOY).avisadas === 2 && !c3.log.bit.some(b => /no salió/.test(b)), 'solo salió el correo: cuenta como avisado');
  const c4 = caja({ cfg: Object.assign({}, cfg, { vendors: [TEC, TEC2] }), formularios });
  ok(c4.ctx.llegCorte13_(c4.ctx.getConfig(), c4.cfg().vendors, HOY).avisadas === 0 && c4.log.correos.length === 0 && c4.log.push.length === 0 && c4.log.bit.some(b => /no hay administradores activos/.test(b)),
    'sin administradores activos no se le escribe a nadie más, y queda en la bitácora');
  const c5 = caja({ cfg, formularios, sinCandado: true });
  c5.ctx.llegCorte13_(c5.ctx.getConfig(), c5.cfg().vendors, HOY);
  ok(avisos(c5) === 1 && !c5.props.EPI_LLEG_AVISADAS, 'si no hay candado, las marcas no se escriben a medias');
})();

/* 5 · R1 apagada sin la propiedad */
(() => {
  const reservas = [res(A, HOY, '2027-01-02')];
  const D = { ahora: Date.parse('2026-12-30T12:09:00Z'), cfg: { reservas, reservasSync: '2026-12-30 06:05' }, ultimos: { z10ejemplo202: '2026-12-01' } };
  [undefined, '0', '', 'x'].forEach(v => {
    const c = caja(Object.assign({}, D, v === undefined ? {} : { props: { EPI_REPASO_DIAS: v } }));
    const r = c.ctx.llegRepasos_(0);
    ok(r.apagada && c.log.leidas === 0 && c.log.hoja === 0 && c.log.guardados.length === 0 && c.log.correos.length === 0,
      'R1 con EPI_REPASO_DIAS ' + (v === undefined ? 'sin poner' : '= «' + v + '»') + ': apagada, no lee ni escribe nada');
  });
  const c = caja(D);
  c.ctx.syncReservas = () => ({ ok: true, total: 1 });
  c.ctx.cronSyncReservas(EVENTO); c.ctx.cronRevisar06(EVENTO);
  ok(c.log.repasos === 2 && c.log.guardados.length === 0 && c.log.correos.length === 0 && c.log.hoja === 0, 'los activadores corren igual que antes con R1 apagada');
  ok(c.ctx.llegRevisar_({ fecha: HOY, reservas, schedules: [], ultimos: { z10ejemplo202: '2026-12-01' } }).repasos.length === 0, 'la lógica pura tampoco propone nada sin el número de días');
})();

/* 6 · caso A: limpio el 22-dic, 8 días vacío, la reserva entra de noche para el 30-dic */
(() => {
  const reservas = [res(A, HOY, '2027-01-02'), res(B, '2026-12-27', HOY), res(B, HOY, '2027-01-02')];
  const schedules = [fila('s1', HOY, B)];
  const D = { ahora: Date.parse('2026-12-30T06:40:00Z'), props: { EPI_REPASO_DIAS: '5' }, cfg: { reservas, reservasSync: '2026-12-30 00:39', schedules },
    ultimos: { z10ejemplo202: '2026-12-22', z13prueba101: '2026-12-27' } };
  const c = caja(D);
  const pura = c.ctx.llegRevisar_({ fecha: HOY, hoy: HOY, reservas, schedules, ultimos: D.ultimos, repasoDias: 5 });
  ok(pura.llegadas === 2 && pura.repasos.length === 1 && pura.repasos[0].propiedad === A && pura.repasos[0].dias === 8 && pura.repasos[0].ultimo === '2026-12-22',
    'la lógica pura: 8 días desde el último formulario hasta la llegada (y la que tiene salida hoy no es de R1)');
  c.ctx.syncReservas = () => ({ ok: true, total: 3 });
  c.ctx.cronSyncReservas();   // la sincronización de las 00:40 trae la reserva que entró a las 10:31 p. m.
  const g = c.log.guardados[0], t = g && g.lista.filter(s => s.tipo === 'Repaso')[0];
  ok(t && t.propiedad === A && t.fecha === HOY && t.estado === 'tentativa' && t.origen === 'red' && !t.notificadoEn && /^sc_lleg_/.test(t.id) && !!t.vendorEmail,
    'caso A: queda un Repaso TENTATIVO (origen «red») el día de la llegada, con persona propuesta');
  ok(g && g.lista.length === 2 && g.lista[0].id === 's1' && g.lista[0].estado === 'confirmada', 'y no toca la limpieza de salida que ya estaba');
  const m = c.log.correos[0] || { to: [], body: '' }, quien = t && t.vendorEmail === 'tec@x' ? 'Ana Prueba' : 'Luz';
  ok(c.log.correos.length === 1 && m.to.join() === 'adm@x' && m.subject === 'Llegada del ' + HOY + ': repaso por confirmar en ' + A, 'el aviso va solo a los administradores (al técnico no le llega ruta)');
  ok(m.body.indexOf('• ' + A + ' — su última limpieza con formulario fue el 2026-12-22 (hace 8 días). Dejé un repaso como tentativa con ' + quien + ': confírmalo y envía la ruta.') >= 0 &&
    /Nadie recibe la ruta hasta que lo confirmes/.test(m.body), 'y dice desde cuándo no se limpia, con quién quedó la tentativa y qué hacer');
  ok(c.log.push.length === 1 && c.log.push[0].ids.join() === 'v0' && c.log.push[0].titulo === 'Repasos por confirmar' &&
    c.log.push[0].texto === '1 llegada de hoy es a un apartamento que lleva días sin limpieza. El detalle está en tu correo y en Programación.' &&
    c.ctx.pushEpiCuerpo_('app', ['a'], 'x', c.log.push[0].texto).contents.es === c.log.push[0].texto, 'con su aviso de la app a los administradores, sin nombres ni fechas');
  c.ctx.cronSyncReservas(EVENTO); c.ctx.cronRevisar06(EVENTO);
  ok(c.log.guardados.length === 1 && c.log.correos.length === 1 && c.cfg().schedules.filter(s => s.tipo === 'Repaso').length === 1, 'la siguiente sincronización y la revisión de las 6 am no lo duplican ni repiten el aviso');
  const h = c.ctx.cancelarHuerfanas_(c.cfg().schedules, reservas, c.cfg().vendors, HOY);
  ok(h.canceladas.length === 0, 'la cancelación de huérfanas no lo tumba (no nace de una salida)');
  /* si la sincronización de la madrugada no corrió, lo recoge la revisión de las 6 am */
  const c6 = caja(Object.assign({}, D, { ahora: Date.parse('2026-12-30T12:09:00Z'), cfg: Object.assign({}, D.cfg, { reservasSync: '2026-12-30 06:08' }) }));
  c6.ctx.syncReservas = () => ({ ok: true, total: 3 });
  const sinEvento = c6.ctx.cronRevisar06();
  ok(sinEvento && sinEvento.ok && c6.log.repasos === 0 && c6.log.guardados.length === 0 && c6.log.correos.length === 0 && c6.log.hoja === 0,
    'la revisión de la mañana llamada sin evento hace su reparto y no llega a la red de llegadas');
  c6.ctx.cronRevisar06({});
  ok(c6.log.repasos === 0, 'con un evento que no es de un activador, tampoco');
  c6.ctx.cronRevisar06(EVENTO);
  ok(c6.log.repasos === 1, 'con el evento del activador, sí');
  ok(c6.cfg().schedules.filter(s => s.tipo === 'Repaso' && s.estado === 'tentativa' && s.propiedad === A).length === 1 && c6.cfg().schedules.some(s => s.id === 's1' && s.estado === 'confirmada'),
    'la revisión de las 6 am también lo propone, después de su propio reparto');
  /* a la 1:00 pm el repaso sigue sin confirmar: R2 lo dice */
  const c2 = caja({ cfg: { reservas, schedules: c.cfg().schedules }, formularios: [B], props: { EPI_REPASO_DIAS: '5' } });
  c2.ctx.cronAlertaLimpiezas13();
  ok(c2.log.correos.some(x => x.subject === 'Llegada de hoy sin limpieza: ' + A && /sigue como tentativa con/.test(x.body)), 'y si a la 1:00 pm nadie lo confirmó, el corte lo avisa');
  /* nadie puede: se avisa igual, sin tentativa */
  const c3 = caja(Object.assign({}, D, { cfg: Object.assign({}, D.cfg, { vendors: [ADM] }) }));
  const r3 = c3.ctx.llegRepasos_(0);
  ok(r3.repasos === 1 && r3.tentativas === 0 && c3.log.guardados.length === 0 && /No encontré quién lo repase \(.+\): asígnalo a mano\./.test(c3.log.correos[0].body), 'si el motor no encuentra a nadie, no deja tentativa y el aviso pide asignarlo a mano');
})();

/* 7 · cuándo R1 no propone nada */
(() => {
  const reservas = [res(A, HOY, '2027-01-02')];
  const D = { ahora: Date.parse('2026-12-30T12:09:00Z'), props: { EPI_REPASO_DIAS: '5' }, cfg: { reservas, reservasSync: '2026-12-30 06:05' } };
  const c = caja(Object.assign({}, D, { ultimos: {} }));
  const r = c.ctx.llegRepasos_(0);
  ok(r.repasos === 0 && c.log.guardados.length === 0 && c.log.correos.length === 0 && c.log.bit.some(b => /sin ningún formulario en la hoja, no propuse nada: Z10 - Ejemplo - 202/.test(b)),
    'sin ningún formulario del apartamento: no propone nada, solo lo anota en la bitácora');
  c.ctx.llegRepasos_(0);
  ok(c.log.hoja === 1 && c.log.bit.length === 1, 'y no vuelve a abrir la hoja ni a anotarlo el mismo día');
  const c2 = caja(Object.assign({}, D, { ultimos: { z10ejemplo202: '2026-12-27' } }));
  ok(c2.ctx.llegRepasos_(0).repasos === 0 && c2.log.guardados.length === 0 && c2.log.correos.length === 0, 'limpio hace 3 días (menos de 5): nada');
  const c3 = caja(Object.assign({}, D, { ultimos: null }));
  ok(c3.ctx.llegRepasos_(0).sinFormularios && c3.log.guardados.length === 0 && c3.log.correos.length === 0 && c3.log.bit.some(b => /no pude leer los formularios/.test(b)), 'si la hoja no se puede leer: nada, y queda en la bitácora');
  const c4 = caja(Object.assign({}, D, { cfg: { reservas, reservasSync: '2026-12-29 20:00' }, ultimos: { z10ejemplo202: '2026-12-01' } }));
  ok(c4.ctx.llegRepasos_(0).sinLectura && c4.log.hoja === 0 && c4.log.guardados.length === 0, 'con una copia vieja de las reservas (10 h): nada');
  const c5 = caja(Object.assign({}, D, { cfg: { reservas, reservasSync: '2026-12-30 06:05', props: [{ name: A, pausa: { activa: true } }] }, ultimos: { z10ejemplo202: '2026-12-01' } }));
  ok(c5.ctx.llegRepasos_(0).repasos === 0 && c5.log.guardados.length === 0, 'apartamento en pausa: nada');
  const c6 = caja(Object.assign({}, D, { cfg: { reservas, reservasSync: '2026-12-30 06:05', schedules: [fila('x1', HOY, A, { estado: 'cancelada', canceladaPor: 'admin', tipo: 'Repaso' })] }, ultimos: { z10ejemplo202: '2026-12-01' } }));
  ok(c6.ctx.llegRepasos_(0).repasos === 0 && c6.log.guardados.length === 0, 'una persona canceló el repaso de ese día: no se vuelve a proponer');
  const c7 = caja(Object.assign({}, D, { cfg: { reservas: [res(A, HOY, '2027-01-02', { status: 'cancelled' })], reservasSync: '2026-12-30 06:05' }, ultimos: { z10ejemplo202: '2026-12-01' } }));
  ok(c7.ctx.llegRepasos_(0).repasos === 0 && c7.log.guardados.length === 0, 'reserva cancelada: nada');
})();

/* 8 · las llegadas de mañana en la corrida de las 6 pm, y la llegada que desaparece */
(() => {
  const ahora = Date.parse('2026-12-31T00:05:00Z');   // 30-dic 6:05 pm
  const reservas = [res(A, MAN, '2027-01-03'), res(B, '2026-12-28', HOY), res(B, MAN, '2027-01-04')];
  const D = { ahora, props: { EPI_REPASO_DIAS: '5' }, cfg: { reservas, reservasSync: '2026-12-30 18:04', schedules: [fila('s1', HOY, B)] },
    ultimos: { z10ejemplo202: '2026-12-22', z13prueba101: '2026-12-20' } };
  const c = caja(D);
  c.ctx.syncReservas = () => ({ ok: true, reservas });
  c.ctx.SCHED.programar = () => ({ asignaciones: [], sinAsignar: [], alertas: [], desde: MAN, hasta: '2027-01-02' });
  const r = c.ctx.cronProgramar18();
  const rep = c.cfg().schedules.filter(s => s.tipo === 'Repaso');
  ok(r.ok && rep.length === 1 && rep[0].propiedad === A && rep[0].fecha === MAN && rep[0].estado === 'tentativa' && rep[0].origen === 'red', 'a las 6 pm: repaso tentativo para la llegada de mañana');
  ok(!rep.some(s => s.propiedad === B), 'el que tuvo salida hoy no entra: su limpieza es de hoy y el formulario puede estar por subir');
  ok(c.log.correos.filter(x => /repaso por confirmar/.test(x.subject)).length === 1 && c.log.push.some(x => x.texto === '1 llegada de mañana es a un apartamento que lleva días sin limpieza. El detalle está en tu correo y en Programación.'),
    'con un solo aviso (el de la app dice «mañana», sin la fecha)');
  /* al día siguiente la reserva ya no está */
  const c2 = caja({ ahora: Date.parse('2026-12-31T12:09:00Z'), props: Object.assign({}, c.props), cfg: Object.assign({}, c.cfg(), { reservas: [reservas[2]], reservasSync: '2026-12-31 06:05' }), ultimos: D.ultimos });
  const r2 = c2.ctx.llegRepasos_(0), baja = c2.cfg().schedules.filter(s => s.tipo === 'Repaso')[0];
  ok(r2.bajas === 1 && baja.estado === 'cancelada' && baja.canceladaPor === 'sistema' && baja.estadoPrev === 'tentativa' && /llegada ya no existe/.test(baja.motivoCancel), 'si la llegada desaparece, el repaso tentativo se da de baja (firmado por el sistema)');
  /* si ya estaba confirmado (alguien recibió la ruta), no se toca */
  const conf = c.cfg().schedules.map(s => (s.tipo === 'Repaso' ? Object.assign({}, s, { estado: 'confirmada', notificadoEn: MAN }) : s));
  const c3 = caja({ ahora: Date.parse('2026-12-31T12:09:00Z'), props: { EPI_REPASO_DIAS: '5' }, cfg: { reservas: [reservas[2]], reservasSync: '2026-12-31 06:05', schedules: conf }, ultimos: { z13prueba101: HOY } });
  ok(c3.ctx.llegRepasos_(0).bajas === 0 && c3.log.guardados.length === 0, 'un repaso ya confirmado no lo da de baja el sistema');
})();

process.exit(fallo);
