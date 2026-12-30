/* Los códigos de acceso: quién los recibe, quién los cambia y cómo se piden (apps-script/codigos.js). Con los mismos dobles
   de permisos-equipo.js: carga TODO el Apps Script, entra por route() como cualquier pantalla y no toca la red. Todos los
   códigos, nombres y correos de aquí son inventados.
   node .github/codigos-permisos.js [carpeta] */
const fs = require('fs'), path = require('path');
const { mundo, EQUIPO, ROBOT, RAIZ } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const prueba = (m, f) => { try { f(); } catch (e) { fallo = 1; console.log('::error::' + m + ': ' + e.message); } };
const copia = x => JSON.parse(JSON.stringify(x)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const HOY = new Date().toISOString().slice(0, 10), dia = n => new Date(Date.parse(HOY) + n * 86400000).toISOString().slice(0, 10), T = '@prueba.test';
const lunes = f => { const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const quincena = f => { const base = Date.UTC(2024, 0, 1), n = Math.round((Date.parse(lunes(f)) - base) / 86400000); return new Date(base + Math.floor(n / 14) * 14 * 86400000).toISOString().slice(0, 10); };
/* Cuatro propiedades: A y B con código de la quincena, C con uno fijo, D con el de antes en su ficha (nunca se le cargó otro),
   E tuvo uno hace meses y hoy no tiene (el de su ficha ya no vale) y F no usa código. */
const C = { A: 'CLAVE-AAA', B: 'CLAVE-BBB', C: 'FIJA-CCC', D: 'FICHA-DDD', E: 'VENCIDA-EEE', E2: 'FICHA-EEE', M: 'MANANA-AAA' };
const TODOS = Object.values(C);
const codigos = () => { const o = { __cfg: { 'casa c': { mode: 'permanent', permCode: C.C }, 'casa f': { mode: 'none', permCode: '' } }, '2025-01-06': { 'casa e': C.E } }; o[quincena(HOY)] = { 'casa a': C.A, 'casa b': C.B }; if (quincena(dia(1)) !== quincena(HOY)) o[quincena(dia(1))] = { 'casa a': C.M }; return o; };
const props = () => ['A', 'B', 'C', 'D', 'E', 'F'].map((x, i) => Object.assign({ id: 'p' + i, name: 'Casa ' + x, cuartos: 1 }, x === 'D' ? { codigoAcceso: C.D } : x === 'E' ? { codigoAcceso: C.E2 } : {}));
const fila = (id, fecha, quien, casa, mas) => Object.assign({ id, fecha, vendorEmail: quien + T, vendorId: '', propiedad: 'Casa ' + casa, tipo: 'Limpieza', habitaciones: 1, hora: '11:00', horaFin: '15:00', orden: 1, estado: 'confirmada', notificadoEn: HOY, codigoAcceso: casa === 'D' ? C.D : casa === 'E' ? C.E2 : '' }, mas);
const ruta = () => [fila('s1', HOY, 'ana', 'A'), fila('s2', HOY, 'eva', 'B'), fila('s3', HOY, 'ext', 'C'), fila('s4', HOY, 'ana', 'D'), fila('s5', HOY, 'eva', 'E'), fila('s6', dia(1), 'ana', 'A'), fila('s7', dia(-3), 'ana', 'B'), fila('s8', HOY, 'ana', 'E'), fila('s9', HOY, 'eva', 'F')];
const M = o => {
  const w = mundo(Object.assign({ cfg: [['vendors', JSON.stringify(EQUIPO())], ['vendors_n', '1'], ['company', '{}'], ['props', JSON.stringify(props())], ['codigos', JSON.stringify(codigos())]] }, o));
  const cols = w.cx.SCHED_COLS; w.hojas.Programacion = [cols.slice()].concat(ruta().map(s => cols.map(k => (s[k] == null ? '' : s[k]))));
  w.login['otraapp' + T].apps = { mi: 'admin_principal' };   // una cuenta que solo usa otra app
  w.van = []; w.cx.GmailApp = { sendEmail: (a, s, t, x) => { w.van.push({ a, s, t, html: x.htmlBody }); } };
  return w;
};
const pide = (w, q, cuerpo) => w.pide(q === 'robot' ? '' : q, Object.assign({}, cuerpo, q === 'robot' ? { robot: ROBOT } : {}));
const lee = (w, q, mas) => { const r = pide(w, q, Object.assign({ action: 'getConfig' }, mas)); if (!r.ok) throw new Error((q || 'sin sesión') + ' no lee: ' + r.error); return r.data; };
const val = (w, k) => { const f = w.cfg.find(x => x[0] === k); return f && JSON.parse(f[1]); };
const hoja = w => { const cols = w.hojas.Programacion[0]; return w.hojas.Programacion.slice(1).filter(f => f[0]).map(f => Object.fromEntries(cols.map((k, i) => [k, f[i]]))); };
const lleva = (x, cuales) => { const t = JSON.stringify(x); return (cuales || TODOS).filter(c => t.includes(c)); };
const bit = w => (w.hojas.Bitacora || w.hojas['Bitácora'] || Object.values(w.hojas).find(h => h && h[0] && h[0][0] === 'cuando') || []).slice(1);
const NOMBRE = { '': 'sin sesión', otraapp: 'una cuenta de otra app', nadie: 'una cuenta sin ficha en el equipo', baja: 'una cuenta con la ficha de baja', ana: 'técnica', eva: 'supervisora', ext: 'proveedor externo', segundo: 'administrador secundario', jefa: 'administrador principal', robot: 'el robot del Hub' };
const FUERA = ['', 'otraapp', 'nadie', 'baja'], EQUIPO_EPI = ['ana', 'eva', 'ext'], ADMIN = ['segundo', 'jefa', 'robot'];

/* 1. Quién recibe los códigos al leer */
for (const slim of [undefined, 1]) for (const q of FUERA) prueba('leer ' + q, () => {
  const w = M(); lee(w, 'jefa', { slim });   // la caché queda llena con todo
  const c = lee(w, q, { slim }), cual = NOMBRE[q] + (slim ? ' (ligera)' : '');
  ok(!lleva(c).length, cual + ': la respuesta no trae ningún código');
  ok(Array.isArray(c.props) && c.props.length === 6 && Array.isArray(c.schedules) && c.schedules.length === ruta().length && c.schedules.every(s => s.propiedad && s.fecha), cual + ': el programa y las propiedades sí llegan, para pintar la pantalla');
  ok(c.codigos && c.codigos.__sin === 1 && c.props.filter(x => x._sc).length === 2 && c.schedules.filter(s => s._sc).length === 3, cual + ': lo que salió sin código va marcado');
});
for (const slim of [undefined, 1]) for (const q of ['ana', 'eva'].concat(ADMIN)) prueba('leer ' + q, () => {
  const c = lee(M(), q, { slim }), cual = NOMBRE[q] + (slim ? ' (ligera)' : '');
  ok(igual(c.codigos, codigos()) && igual(c.props, props()) && igual(c.schedules.map(s => s.codigoAcceso), ruta().map(s => s.codigoAcceso)) && !JSON.stringify(c).includes('_sc'), cual + ': recibe los códigos como siempre');
});
prueba('versiones', () => {
  const con = () => { const w = M(); w.cx.svWrite_({ [HOY]: [{ id: 'v1', ts: 1, autor: 'x', motivo: 'm', n: 2, filas: ruta().slice(3, 5) }] }); return w; };
  for (const q of FUERA) { const w = con(), r = pide(w, q, { action: 'getHeavy' }), c = lee(w, q); ok(r.ok && !lleva(r.data).length && !lleva(c).length && r.data.schedvers[HOY][0].filas.length === 2, 'versiones de la programación, ' + NOMBRE[q] + ': llegan sin códigos'); }
  for (const q of ['ana', 'segundo', 'jefa']) { const r = pide(con(), q, { action: 'getHeavy' }); ok(r.ok && lleva(r.data).length === 2, 'versiones de la programación, ' + NOMBRE[q] + ': como siempre'); }
});
prueba('yo', () => {
  const y = q => lee(M(), q).codigosYo;
  ok(igual(y('ana'), { recibe: 'todos', cambia: false, pide: true, externo: false, pedidos: 0 }) && igual(y('ext'), { recibe: 'suyos', cambia: false, pide: true, externo: true, pedidos: 0 }) && igual(y('segundo'), { recibe: 'todos', cambia: true, pide: true, externo: false, pedidos: 0 })
    && igual(y('nadie'), { recibe: 'ninguno', cambia: false, pide: false, externo: false, pedidos: 0 }) && !('codigosYo' in lee(M(), '')), 'la pantalla sabe qué puede cada quien, sin recibir ningún código de más');
});

/* 2. Quién los cambia */
const guarda = (w, q, key, value) => pide(w, q, { action: 'saveConfig', key, value });
prueba('cambiar', () => {
  for (const q of FUERA.concat(EQUIPO_EPI)) for (const v of [{}, { [quincena(HOY)]: { 'casa a': 'OTRA' } }]) {
    const w = M(), antes = JSON.stringify(w.cfg), r = guarda(w, q, 'codigos', v);
    ok(!r.ok && JSON.stringify(w.cfg) === antes, NOMBRE[q] + ': no ' + (Object.keys(v).length ? 'cambia' : 'borra') + ' los códigos');
  }
  for (const q of ADMIN) { const w = M(), n = Object.assign(codigos(), { [quincena(dia(14))]: { 'casa b': 'NUEVA-1' } }), r = guarda(w, q, 'codigos', n); ok(r.ok && igual(val(w, 'codigos'), n), NOMBRE[q] + ': crea, cambia y borra códigos'); }
  for (const e of ['', '1', '0']) { const w = M({ props: { SESION_EXIGIR: e } }), r = guarda(w, '', 'codigos', {}); ok(!r.ok && r.error === 'session' && igual(val(w, 'codigos'), codigos()), 'sin sesión los códigos no se guardan (SESION_EXIGIR «' + e + '»)'); }
  const w = M(), sin = lee(w, '').codigos, r = guarda(w, 'jefa', 'codigos', Object.assign({}, sin, { [quincena(HOY)]: { 'casa a': 'UNA' } }));
  ok(!r.ok && /Recarga/.test(r.error) && igual(val(w, 'codigos'), codigos()), 'un administrador con una pantalla que abrió sin códigos no borra los guardados: se le pide recargar');
});
prueba('lo que salió sin código no se borra al guardarlo', () => {
  for (const q of FUERA.concat(EQUIPO_EPI)) {
    let w = M(), c = lee(w, q), r = guarda(w, q, 'schedules', c.schedules.map(s => (s.id === 's1' ? Object.assign({}, s, { vendorEmail: 'eva' + T, codigoAcceso: 'PUESTA-1' }) : Object.assign({}, s, { codigoAcceso: '' }))).concat(fila('s10', HOY, 'ana', 'D', { codigoAcceso: 'PUESTA-2' })));
    const h = hoja(w);
    ok(r.ok && igual(h.slice(0, 9).map(s => s.codigoAcceso), ruta().map(s => s.codigoAcceso)) && h.find(s => s.id === 's1').vendorEmail === 'eva' + T && h.find(s => s.id === 's10').codigoAcceso === C.D, NOMBRE[q] + ': al guardar la programación, el código de cada trabajo queda como estaba y lo demás sí cambia');
    w = M(); c = lee(w, q); r = guarda(w, q, 'props', c.props.map(x => Object.assign({}, x, { cuartos: 2, codigoAcceso: x.id === 'p0' ? 'PUESTA-3' : '' })));
    ok(r.ok && igual(val(w, 'props').map(x => [x.id, x.cuartos, x.codigoAcceso || '']), props().map(x => [x.id, 2, x.codigoAcceso || ''])) && !JSON.stringify(val(w, 'props')).includes('_sc'), NOMBRE[q] + ': al guardar las propiedades, el código de cada una queda como estaba');
  }
  let w = M(), sin = lee(w, ''), r = guarda(w, 'jefa', 'props', sin.props.map(x => (x.id === 'p1' ? Object.assign({}, x, { codigoAcceso: 'NUEVA-B' }) : x)));
  ok(r.ok && igual(val(w, 'props'), props().map(x => (x.id === 'p1' ? Object.assign(x, { codigoAcceso: 'NUEVA-B' }) : x))), 'administrador con propiedades recibidas sin código: se conservan los guardados y su cambio queda');
  w = M(); r = guarda(w, 'jefa', 'schedules', sin.schedules); ok(r.ok && igual(hoja(w).map(s => s.codigoAcceso), ruta().map(s => s.codigoAcceso)), 'administrador con una programación recibida sin códigos: se conservan los guardados');
  w = M(); r = guarda(w, 'segundo', 'props', props().map(x => (x.id === 'p3' ? Object.assign(x, { codigoAcceso: '' }) : x))); ok(r.ok && !val(w, 'props')[3].codigoAcceso, 'un administrador sí quita el código de una propiedad');
});

/* 3. «Necesito un código» */
const MOTIVO = 'Cubro a una compañera que se enfermó', pedir = (w, q, casa, motivo) => pide(w, q, { action: 'pedirCodigo', propiedad: 'Casa ' + casa, motivo: motivo === undefined ? MOTIVO : motivo });
const ADMINS = ['jefa', 'segundo', 'marcado'].map(x => x + T).sort().join();
prueba('pedir', () => {
  let w = M(), r = pedir(w, 'ana', 'B');
  ok(r.ok && igual(r.data, { estado: 'entregado', codigo: C.B, propiedad: 'Casa B', vence: dia(13 + (Date.parse(quincena(HOY)) - Date.parse(HOY)) / 86400000) }), 'técnica: lo pide con su motivo y lo recibe al momento');
  let b = bit(w).filter(f => f[1] === 'codigo');
  ok(b.length === 1 && /Ana/.test(b[0][2]) && /Casa B/.test(b[0][2]) && b[0][2].includes(MOTIVO) && /no es de sus trabajos/.test(b[0][2]) && b[0][0] && b[0][3] === 'ana' + T, 'queda en la Bitácora: quién, qué propiedad, el motivo y la hora');
  ok(w.van.map(x => x.a).sort().join() === ADMINS && w.van.every(x => /Casa B/.test(x.s) && x.t.includes(MOTIVO) && /Ana/.test(x.t)), 'sale el aviso por correo a los administradores, y a nadie más');
  ok(!lleva(bit(w)).length && !lleva(w.van).length, 'el código no se escribe ni en la Bitácora ni en el correo');
  r = pedir(w, 'ana', 'B'); ok(r.ok && r.data.codigo === C.B && w.van.length === 3 && bit(w).filter(f => f[1] === 'codigo').length === 2, 'si lo vuelve a pedir lo recibe y se anota, sin otro correo');
  r = pedir(w, 'ana', 'A'); ok(r.ok && r.data.codigo === C.A && /\(es de sus trabajos/.test(bit(w).filter(f => f[1] === 'codigo')[2][2]), 'uno de sus propios trabajos también se puede pedir, y se anota que era suyo');
  ok(pedir(M(), 'eva', 'C').data.codigo === C.C && pedir(M(), 'eva', 'C').data.vence === '' && pedir(M(), 'ana', 'D').data.codigo === C.D, 'da el mismo código que la pantalla: el fijo y el de la ficha cuando nunca hubo otro');
  for (const m of ['', '   ', 'ya', '.......', null]) { w = M(); r = pedir(w, 'ana', 'B', m); ok(!r.ok && /motivo/.test(r.error) && !lleva(r).length && !w.van.length && !bit(w).length, 'sin motivo no hay código (' + JSON.stringify(m) + ')'); }
  w = M(); r = pedir(w, 'ana', 'Z'); ok(!r.ok && !w.van.length, 'una propiedad que no está en la lista no se pide');
  for (const q of FUERA) { w = M(); r = pedir(w, q, 'B'); ok(!r.ok && (q ? /ficha activa/.test(r.error) : r.error === 'session') && !lleva(r).length && !w.van.length, NOMBRE[q] + ': no puede pedir un código'); }
  w = M(); r = pedir(w, 'ana', 'E'); ok(r.ok && r.data.estado === 'sin_codigo' && !lleva(r).length && w.van.length === 3 && /Falta cargar/.test(w.van[0].s), 'si no hay código cargado, lo dice y avisa a los administradores para que lo carguen');
  w = M(); r = pedir(w, 'ana', 'F'); ok(r.ok && r.data.estado === 'no_usa' && !w.van.length, 'una propiedad que no usa código lo dice');
  w = M(); for (let i = 0; i < 6; i++) r = pedir(w, 'ana', 'B'); ok(r.data.estado === 'entregado', 'seis pedidos seguidos: los recibe'); r = pedir(w, 'ana', 'C'); ok(r.ok && r.data.estado === 'espera' && !lleva(r).length, 'del séptimo en adelante espera el sí de un administrador');
  w = M(); w.cx.GmailApp = { sendEmail() { throw new Error('sin correo'); } }; w.cx.MailApp = { sendEmail() { throw new Error('sin correo'); } }; r = pedir(w, 'ana', 'B'); ok(r.ok && r.data.codigo === C.B, 'si el correo de aviso falla, igual recibe su código');
});
prueba('proveedor externo', () => {
  const lista = (w, q) => pide(w, q, { action: 'codigosPedidos' }), resp = (w, q, id, si) => pide(w, q, { action: 'responderCodigo', id, si });
  let w = M(), r = pedir(w, 'ext', 'B'), id = r.data.id;
  ok(r.ok && r.data.estado === 'espera' && id && !lleva(r).length, 'proveedor externo: su pedido queda esperando, sin código');
  ok(w.van.map(x => x.a).sort().join() === ADMINS && /Piden un código/.test(w.van[0].s) && /proveedor externo/.test(bit(w)[0][2]), 'y sale el aviso a los administradores y queda en la Bitácora');
  r = pedir(w, 'ext', 'B'); ok(r.data.id === id && w.van.length === 3, 'pedirlo otra vez no hace otro pedido ni otro correo');
  let l = lista(w, 'segundo'); ok(l.ok && l.data.admin && l.data.pedidos.length === 1 && l.data.pedidos[0].estado === 'espera' && l.data.pedidos[0].motivo === MOTIVO && !lleva(l).length, 'un administrador ve el pedido con su motivo');
  ok(lista(w, 'ext').data.pedidos.length === 1 && !lleva(lista(w, 'ext')).length && !lista(w, 'ana').data.pedidos.length && !lista(w, '').ok && !lista(w, 'otraapp').data.pedidos.length, 'el proveedor ve solo el suyo, todavía sin código; nadie más lo ve');
  for (const q of ['ana', 'eva', 'ext', 'nadie', 'otraapp', '']) ok(!resp(w, q, id, true).ok && lista(w, 'segundo').data.pedidos[0].estado === 'espera', NOMBRE[q] + ': no puede dar el sí');
  r = resp(w, 'segundo', id, true); l = lista(w, 'ext');
  ok(r.ok && r.data.estado === 'si' && l.data.pedidos[0].codigo === C.B && pedir(w, 'ext', 'B').data.codigo === C.B, 'con el sí de un administrador, el proveedor recibe su código');
  ok(w.van[w.van.length - 1].a === 'ext' + T && !lleva(w.van).length && /dijo que sí/.test(bit(w).map(f => f[2]).join('|')) && !lleva(bit(w)).length, 'se le avisa por correo (sin el código) y el sí queda en la Bitácora');
  ok(pedir(w, 'ext', 'A').data.estado === 'espera', 'el sí vale para esa propiedad: otra se pide de nuevo');
  w = M(); id = pedir(w, 'ext', 'C').data.id; resp(w, 'jefa', id, false); l = lista(w, 'ext');
  ok(l.data.pedidos[0].estado === 'no' && !lleva(l).length && resp(w, 'jefa', id, true).data.ya === true && lista(w, 'ext').data.pedidos[0].estado === 'no', 'con el no, no hay código, y una respuesta dada no se cambia');
  w = M(); id = pedir(w, 'ext', 'B').data.id; const p = JSON.parse(w.props.EPI_COD_PEDIDOS); p[0].fecha = dia(-1); w.props.EPI_COD_PEDIDOS = JSON.stringify(p);
  ok(!resp(w, 'jefa', id, true).ok && !lista(w, 'ext').data.pedidos.length, 'un pedido vale solo el día en que se hizo');
});

/* 4. Cada quien, los códigos de sus trabajos: escrito, apagado, medido y con marcha atrás al instante */
prueba('etapa 2', () => {
  const w = M(), vig = (c, s, viejo) => w.cx.codigoVigente_(c, s.propiedad, s.fecha, viejo);
  lee(w, 'jefa');
  ok(igual(lee(w, 'ana').codigos, codigos()), 'apagado (como sale de fábrica): el equipo recibe todos');
  w.props.EPI_CODIGOS_POR_TRABAJO = '1';
  for (const [q, suyas, ajenos] of [['ana', ['s1', 's4', 's6', 's8'], [C.B, C.C, C.E]], ['eva', ['s2', 's5', 's9'], [C.A, C.C, C.D, C.M]], ['ext', ['s3'], [C.A, C.B, C.D, C.E, C.E2]]]) {
    const c = lee(w, q), mias = ruta().filter(s => suyas.includes(s.id));
    ok(!lleva(c, ajenos).length, 'encendido, ' + NOMBRE[q] + ': no recibe códigos de trabajos que no son suyos');
    ok(mias.every(s => vig(c.codigos, s, c.schedules.find(x => x.id === s.id).codigoAcceso) === vig(codigos(), s, s.codigoAcceso)) && mias.some(s => vig(codigos(), s, s.codigoAcceso)), 'encendido, ' + NOMBRE[q] + ': en cada trabajo suyo ve el mismo código que antes');
    ok(c.codigosYo.recibe === 'suyos' && c.codigos.__sin === 1 && c.schedules.length === ruta().length, 'encendido, ' + NOMBRE[q] + ': la programación llega entera y la pantalla sabe que trae solo lo suyo');
  }
  ok(vig(lee(w, 'ana').codigos, ruta()[7], lee(w, 'ana').schedules[7].codigoAcceso) === '' && vig(lee(w, 'ana').codigos, ruta()[3], lee(w, 'ana').schedules[3].codigoAcceso) === C.D, 'encendido: el código viejo de la ficha no revive donde ya hubo otro, y sigue donde nunca lo hubo');
  for (const q of ADMIN) ok(igual(lee(w, q).codigos, codigos()), 'encendido, ' + NOMBRE[q] + ': recibe todos');
  for (const q of FUERA) ok(!lleva(lee(w, q)).length, 'encendido, ' + NOMBRE[q] + ': ninguno');
  ok(pedir(w, 'ana', 'B').data.codigo === C.B, 'encendido: el botón «Necesito un código» sigue dando el de un reemplazo');
  ok(igual(w.cx.codigosGuardados_(), codigos()), 'encendido: el correo de la ruta lee los códigos completos');
  delete w.props.EPI_CODIGOS_POR_TRABAJO; ok(igual(lee(w, 'ana').codigos, codigos()) && igual(lee(w, 'ana').props, props()), 'al borrar la Propiedad vuelve a recibir todos en la lectura siguiente');
  for (const v of ['0', 'si', 'true', '']) { w.props.EPI_CODIGOS_POR_TRABAJO = v; ok(igual(lee(w, 'ana').codigos, codigos()), 'solo «1» lo enciende (' + JSON.stringify(v) + ')'); }
});
prueba('medición', () => {
  const mide = (w, q) => pide(w, q, { action: 'codigosMedicion' });
  let w = M(); lee(w, 'ana'); lee(w, 'ana'); lee(w, 'eva'); lee(w, 'jefa'); lee(w, '');
  let m = mide(w, 'segundo').data;
  ok(m.porTrabajo === false && m.mide === true && m.lecturas === 2 && m.sinCodigo === 0 && m.desde === HOY, 'se cuenta cada persona del equipo que lee (una vez), y nadie habría quedado sin código');
  pedir(w, 'ana', 'B'); pedir(w, 'ana', 'A'); pedir(w, 'ext', 'B'); lee(w, 'nadie'); lee(w, 'nadie'); lee(w, 'otraapp'); m = mide(w, 'robot').data;
  ok(m.botonFuera === 2 && m.botonDentro === 1 && m.esperaAdmin === 1 && m.sinFicha === 1 && m.dias[HOY].botonFuera === 2, 'se cuentan los pedidos del botón (de sus trabajos y de fuera), los que esperan y las cuentas con permiso y sin ficha');
  ok(bit(w).filter(f => /no recibió códigos/.test(f[2])).length === 1, 'una cuenta con permiso de Epi y sin ficha activa queda anotada en la Bitácora, una vez');
  for (const q of ['ana', 'eva', 'ext', 'nadie', 'otraapp', '']) ok(!mide(w, q).ok, NOMBRE[q] + ': no ve la medición');
  ok(!/@|Ana|Casa/.test(JSON.stringify(m)), 'la medición son solo números');
  /* Una persona a la que la pantalla reconoce por otra ficha que el servidor: habría quedado sin esos códigos. */
  w = M(); const l = EQUIPO(); l.splice(2, 0, { id: 'v8', name: 'Otra', email: 'otra' + T, active: true, tipo: 'interno', prevEmails: ['ana' + T] }); w.cfg.find(f => f[0] === 'vendors')[1] = JSON.stringify(l);
  w.hojas.Programacion.push(w.cx.SCHED_COLS.map(k => { const s = fila('s11', HOY, 'otra', 'B', { vendorId: 'v8' }); return s[k] == null ? '' : s[k]; }));
  lee(w, 'ana'); m = mide(w, 'jefa').data; ok(m.sinCodigo === 1 && bit(w).some(f => /habría quedado hoy sin 1 código/.test(f[2])), 'si a alguien le habría faltado un código, se cuenta y se anota');
  w = M({ props: { EPI_CODIGOS_MEDIR: '0' } }); lee(w, 'ana'); ok(mide(w, 'jefa').data.lecturas === 0 && mide(w, 'jefa').data.mide === false, 'la medición se apaga con su Propiedad');
  w = M(); w.cx.codMedirLectura_ = () => { throw new Error('rota'); }; ok(lee(w, 'ana').codigos, 'si la medición falla, la lectura sigue');
});

/* 5. El correo de la ruta lleva los códigos a quien hoy los recibe para sus trabajos */
prueba('correo de la ruta', () => {
  for (const enc of ['', '1']) {
    const w = M({ props: { EPI_CODIGOS_POR_TRABAJO: enc } }), n = w.cx.notificarDia_(ruta().filter(s => s.fecha === HOY), EQUIPO(), HOY, 'programacion');
    const de = q => w.van.filter(x => x.a === q + T).map(x => x.html + x.t).join(' ');
    ok(n === 3 && [C.A, C.D].every(c => de('ana').includes(c)) && de('eva').includes(C.B) && de('ext').includes(C.C) && !de('ana').includes(C.B) && !de('ana').includes(C.E2), 'el correo de la ruta lleva a cada persona el código de sus trabajos' + (enc ? ' (con la etapa 2 encendida)' : ''));
  }
});

/* 7. Lo que pidió la revisión de seguridad: una comprobación por arreglo */
const conEquipo = f => { const w = M(), l = EQUIPO(); f(l, w); w.cfg.find(x => x[0] === 'vendors')[1] = JSON.stringify(l); return w; };
const ficha = (l, id) => l.find(v => v.id === id);
const verPedidos = (w, q) => pide(w, q, { action: 'codigosPedidos' }), responde = (w, q, id, si) => pide(w, q, { action: 'responderCodigo', id, si });
prueba('quién es del equipo', () => {
  for (const [campo, como] of [['notifEmail', 'el correo de avisos'], ['prevEmails', 'un correo anterior']]) for (const q of ['otraapp', 'baja']) {
    const w = conEquipo(l => { ficha(l, 'v3')[campo] = campo === 'prevEmails' ? [q + T] : q + T; }), c = lee(w, q), r = pedir(w, q, 'B');
    ok(!lleva(c).length && c.codigosYo.recibe === 'ninguno' && !r.ok && !lleva(r).length, NOMBRE[q] + ' con un correo que es ' + como + ' de la ficha de otra persona: no recibe códigos ni los pide');
  }
  const w = M(); w.login['vieja' + T] = { user_id: 'U99', email: 'vieja' + T, apps: { epi: 'tecnico_limpieza' } };
  ok(igual(lee(w, 'vieja').codigos, codigos()) && pedir(w, 'vieja', 'B').data.codigo === C.B, 'alguien del equipo que entra con el correo anterior de su ficha, con su permiso de Epi: los recibe como siempre');
});
prueba('quién es externo', () => {
  for (const t of [undefined, '', 'Externo', 'proveedor']) {
    const w = conEquipo(l => { if (t === undefined) delete ficha(l, 'v3').tipo; else ficha(l, 'v3').tipo = t; }), y = lee(w, 'ana').codigosYo, r = pedir(w, 'ana', 'B');
    ok(y.externo === true && y.recibe === 'suyos' && r.ok && r.data.estado === 'espera' && !lleva(r).length, 'una ficha con tipo ' + JSON.stringify(t) + ' no es «interno»: recibe solo lo suyo y su pedido espera el sí');
  }
});
prueba('guardar listas', () => {
  for (const q of ['ana', 'jefa', 'robot']) for (const key of ['props', 'schedules']) {
    const w = M(), antes = JSON.stringify([w.cfg, w.hojas.Programacion]), rs = [{}, { 0: {} }, 'hola', '{"a":1}', 7, null].map(v => guarda(w, q, key, v));
    ok(rs.every(r => !r.ok && /lista/.test(r.error)) && JSON.stringify([w.cfg, w.hojas.Programacion]) === antes, NOMBRE[q] + ': «' + key + '» solo se guarda si es una lista');
  }
  for (const q of ['ana', 'ext', '']) {
    const w = M(), c = lee(w, q);
    let r = guarda(w, q, 'props', c.props.filter(x => x.id !== 'p3'));
    ok(r.ok && val(w, 'props').length === 6 && val(w, 'props')[3].codigoAcceso === C.D, NOMBRE[q] + ': no quita una propiedad; la que falta se conserva con su código');
    r = guarda(w, q, 'props', c.props.map(x => (x.id === 'p3' ? { id: 'p3', name: 'Casa A', cuartos: 5 } : x)).concat({ id: 'p9', name: 'Casa Z', codigoAcceso: 'PUESTA-9' }));
    const v = val(w, 'props');
    ok(r.ok && v.length === 6 && v[3].codigoAcceso === C.D && v[3].cuartos === 5 && v[3].name === 'Casa D' && !lleva(v, ['PUESTA-9']).length, NOMBRE[q] + ': tampoco agrega ni renombra propiedades, y lo demás que cambió sí queda');
  }
  const w = M(), r = guarda(w, 'segundo', 'props', props().slice(1).concat({ id: 'p9', name: 'Casa Z', codigoAcceso: 'NUEVA-9' }));
  ok(r.ok && val(w, 'props').length === 6 && val(w, 'props')[5].codigoAcceso === 'NUEVA-9' && !val(w, 'props').some(x => x.id === 'p0'), 'un administrador sí agrega y quita propiedades');
});
prueba('lo que no es un dato no se copia', () => {
  for (const q of ['ana', 'ext', '']) {
    const w = M(), mala = '"__proto__":{"codigoAcceso":"COLADA-1"},"constructor":{"codigoAcceso":"COLADA-2"},"prototype":{"codigoAcceso":"COLADA-3"},';
    const filas = lee(w, q).schedules.map(s => { const o = Object.assign({}, s); if (s.id === 's1') delete o.codigoAcceso; return o; }).concat((({ codigoAcceso, ...o }) => o)(fila('s20', HOY, 'ana', 'A')));
    const texto = JSON.stringify(filas).replace('"id":"s1"', mala + '"id":"s1"').replace('"id":"s20"', mala + '"id":"s20"'), r = guarda(w, q, 'schedules', texto), h = hoja(w);
    ok(texto.split('COLADA-1').length === 3 && r.ok && h.length === 10 && !lleva([h, w.cfg], ['COLADA-1', 'COLADA-2', 'COLADA-3']).length && igual(h.slice(0, 9).map(s => s.codigoAcceso), ruta().map(s => s.codigoAcceso)) && h[9].codigoAcceso === '',
      NOMBRE[q] + ': una fila sin código y con llaves que no son datos no deja ningún código puesto');
  }
});
prueba('tope de pedidos', () => {
  let w = M(); const ids = ['A', 'B', 'D'].map(c => pedir(w, 'ext', c).data.id); let r = pedir(w, 'ext', 'E');
  ok(ids.every(Boolean) && !r.ok && /pedidos/.test(r.error) && igual(verPedidos(w, 'jefa').data.pedidos.map(x => x.id), ids) && w.van.length === 9, 'tres pedidos por persona y día que necesitan el sí: el cuarto no entra, no manda correo y los tres siguen ahí');
  w = M(); for (let i = 0; i < 6; i++) pedir(w, 'ana', 'B'); for (const c of ['C', 'D', 'A']) pedir(w, 'ana', c); r = pedir(w, 'ana', 'E');
  ok(!r.ok && verPedidos(w, 'jefa').data.pedidos.length === 3, 'lo mismo para quien pasó del tope de pedidos seguidos');
  w = M(); const id = pedir(w, 'ext', 'B').data.id; responde(w, 'jefa', id, false); const n = w.van.length, b = bit(w).length; r = pedir(w, 'ext', 'B');
  ok(r.ok && r.data.estado === 'no' && !lleva(r).length && w.van.length === n && bit(w).length === b && verPedidos(w, 'jefa').data.pedidos.length === 1, 'después de un no, pedir otra vez esa propiedad ese día no abre otro pedido, ni correo, ni nota');
  w = M(); const llena = Array.from({ length: 20 }, (_, i) => ({ id: 'x' + i, ficha: 'f' + i, correo: '', nombre: 'N' + i, propiedad: 'Casa A', k: 'casa a', fecha: HOY, motivo: MOTIVO, estado: 'espera', ts: i }));
  w.props.EPI_COD_PEDIDOS = JSON.stringify(llena); r = pedir(w, 'ext', 'B');
  ok(!r.ok && /Llama/.test(r.error) && igual(JSON.parse(w.props.EPI_COD_PEDIDOS), llena) && !w.van.length, 'con la lista del día llena, el pedido nuevo no entra y ninguno de los que esperaban se bota');
  ok(pedir(w, 'ana', 'B').data.codigo === C.B, 'con la lista llena, quien es del equipo sigue recibiendo su código al momento');
  /* La lista se mide en bytes, que es lo que cabe en la Propiedad: con motivos de letras con tilde tampoco se pasa. */
  w = M(); const larga = Array.from({ length: 12 }, (_, i) => Object.assign({}, llena[i], { motivo: 'ñ'.repeat(300) }));
  w.props.EPI_COD_PEDIDOS = JSON.stringify(larga); r = pedir(w, 'ext', 'B', 'ñandú '.repeat(50));
  ok(!r.ok && /Llama/.test(r.error) && Buffer.byteLength(w.props.EPI_COD_PEDIDOS, 'utf8') <= 9000 && igual(JSON.parse(w.props.EPI_COD_PEDIDOS), larga), 'la lista de pedidos nunca pasa de lo que cabe, aunque los motivos lleven tildes');
});
prueba('proveedor externo: solo lo suyo', () => {
  const w = M(); lee(w, 'jefa'); let c = lee(w, 'ext');
  ok(c.codigosYo.recibe === 'suyos' && !lleva(c, [C.A, C.B, C.D, C.E, C.E2, C.M]).length && w.cx.codigoVigente_(c.codigos, 'Casa C', HOY, '') === C.C && c.schedules.length === ruta().length,
    'con «cada quien sus códigos» apagado, el proveedor externo recibe solo los códigos de sus trabajos');
  const id = pedir(w, 'ext', 'B').data.id;
  ok(!lleva([lee(w, 'ext'), verPedidos(w, 'ext')], [C.B]).length && lee(w, 'ext').codigosYo.pedidos === 1, 'el de otra propiedad no le llega por ningún lado mientras espera el sí');
  responde(w, 'segundo', id, true); c = lee(w, 'ext');
  ok(verPedidos(w, 'ext').data.pedidos[0].codigo === C.B && !lleva(c, [C.B]).length && c.codigosYo.pedidos === 1, 'con el sí lo recibe en su pedido, y la pantalla sabe que tiene un pedido que mostrar');
  const correo = w.van[w.van.length - 1];
  ok(correo.a === 'ext' + T && /«Necesito un código»/.test(correo.t) && /tu pedido con el código/.test(correo.t) && !/aparece ahí/.test(correo.t), 'el correo del sí dice dónde está el código: en la tarjeta «Necesito un código»');
  const src = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8');
  ok(/Tus pedidos de hoy/.test(src) && /EPI_COD\.pedidos>0/.test(src), 'y la tarjeta trae y muestra los pedidos de hoy al abrir, como dice el correo');
});
const notas = w => Object.keys(w.props).filter(k => /^EPI_COD_NOTA_/.test(k));
const codPesa = t => Buffer.byteLength(String(t), 'utf8');
const pone = (w, q, id, a, mas) => guarda(w, q, 'schedules', (q && q !== 'robot' && !ADMIN.includes(q) ? lee(w, q).schedules : hoja(w)).map(s => (s.id === id ? Object.assign({}, s, { vendorEmail: a + T }, mas) : s)));
prueba('trabajos asignados sin un administrador', () => {
  let w = M(), r = pone(w, 'ext', 's1', 'ext');
  ok(r.ok && hoja(w).find(s => s.id === 's1').vendorEmail === 'ext' + T && !lleva(lee(w, 'ext'), [C.A]).length && w.cx.codigoVigente_(lee(w, 'ext').codigos, 'Casa C', HOY, '') === C.C,
    'un trabajo que se pone alguien que no es administrador queda guardado, pero no le da el código; los suyos de antes siguen');
  const nota = JSON.parse(w.props['EPI_COD_NOTA_' + HOY] || 'null');
  ok(igual(notas(w), ['EPI_COD_NOTA_' + HOY]) && nota && !Array.isArray(nota) && Object.values(nota).length === 1 && Object.values(nota).every(e => e.n && !Array.isArray(e.n) && Object.keys(e.n).length === 1 && e.o && typeof e.h === 'string') && !/prueba\.test|v5|Casa/.test(w.props['EPI_COD_NOTA_' + HOY]), 'la nota es un objeto por día: de cada propiedad, quién quedó puesto sin un administrador');
  ok(pedir(w, 'ext', 'A').data.estado === 'espera', 'ese código se pide con el botón y espera el sí');
  { const m = M(); guarda(m, 'ext', 'schedules', hoja(m).map(s => (s.id === 's1' ? Object.assign({}, s, { vendorEmail: 'ext' + T }) : s))); lee(m, 'ext'); lee(m, 'ext');
    ok(pide(m, 'jefa', { action: 'codigosMedicion' }).data.externoSin === 1 && pide(m, 'jefa', { action: 'codigosMedicion' }).data.lecturas === 0 && bit(m).filter(f => /sin su código/.test(f[2])).length === 1, 'y queda contado y anotado para los administradores, una vez'); }
  r = pone(w, 'segundo', 's2', 'ext');
  ok(r.ok && lleva(lee(w, 'ext'), [C.B]).length === 1 && !lleva(lee(w, 'ext'), [C.A]).length, 'el trabajo que le asigna un administrador sí le da su código');
  w = M(); w.cx.schedWrite_(hoja(w).map(s => (s.id === 's1' ? Object.assign({}, s, { vendorEmail: 'ext' + T }) : s)));
  ok(lleva(lee(w, 'ext'), [C.A]).length === 1, 'el que le asigna el servidor también');
  w = M(); guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('s30', HOY, 'ext', 'B')));
  ok(hoja(w).length === 10 && !lleva(lee(w, 'ext'), [C.B]).length, 'un trabajo nuevo que se crea para sí tampoco');
  w = M(); pone(w, 'ext', 's3', 'ext', { propiedad: 'Casa A' });
  ok(!lleva(lee(w, 'ext'), [C.A]).length, 'cambiarle la propiedad a un trabajo suyo tampoco');
  w = M({ props: { EPI_CODIGOS_POR_TRABAJO: '1' } }); pone(w, 'ana', 's2', 'ana');
  ok(!lleva(lee(w, 'ana'), [C.B]).length && lleva(lee(w, 'ana'), [C.D]).length === 1 && pedir(w, 'ana', 'B').data.codigo === C.B, 'con «cada quien sus códigos» encendido vale igual para el equipo, que lo recibe al momento con el botón');
  pone(w, 'ana', 's2', 'eva');
  ok(!notas(w).length && lleva(lee(w, 'eva'), [C.B]).length === 1, 'si el trabajo vuelve a quedar como estaba, la nota se va y nadie pierde su código');
  w = M(); pone(w, 'ana', 's7', 'ext'); ok(!notas(w).length, 'un trabajo de días pasados no se anota: ya no da códigos');
  w = M(); pone(w, 'ext', 's1', 'ext'); pone(w, 'segundo', 's1', 'eva'); pone(w, 'ext', 's1', 'ext'); pone(w, 'ext', 's1', 'eva');
  ok(!notas(w).length && !lleva(lee(w, 'ext'), [C.A]).length, 'lo que asignó un administrador sigue en firme si alguien lo cambia y lo devuelve');
  w = M(); w.props['EPI_COD_NOTA_' + HOY] = '{mal'; ok(!lleva(lee(w, 'ext'), TODOS).length && pedir(w, 'ana', 'B').data.codigo === C.B, 'si la nota de un día no se puede leer, ese día ninguna asignación da códigos por sí sola, y el botón sigue');
  for (const mala of ['[]', '"*"', '{"x":{"n":"*","o":{},"h":""}}', '{"x":{"n":{"a":1},"o":{},"h":""}}', '{"x":{"n":["a"],"o":[],"h":""}}', '{"x":7}']) { w = M(); w.props['EPI_COD_NOTA_' + HOY] = mala; ok(!lleva(lee(w, 'ext'), TODOS).length, 'una nota que no tiene la forma esperada (' + mala + ') tampoco da códigos'); }
});
prueba('fechas', () => {
  const malas = ['2026-13-45', '2026-02-30', HOY + '|x', HOY + 'T00:00', 'zzzz', '', 20261230, HOY.slice(0, 9) + 'é', HOY.slice(0, 8) + '٣١', ' ' + HOY, null];
  for (const q of ['ext', 'ana', '']) {
    const w = M(), antes = JSON.stringify(w.hojas.Programacion), filas = lee(w, q).schedules;
    const rs = malas.map(f => guarda(w, q, 'schedules', filas.map(s => (s.id === 's1' ? Object.assign({}, s, { fecha: f, vendorEmail: 'ext' + T }) : s)))).concat(malas.map(f => guarda(w, q, 'schedules', filas.concat(fila('s40', f, 'ext', 'A')))));
    ok(rs.every(r => !r.ok && /AAAA-MM-DD/.test(r.error)) && JSON.stringify(w.hojas.Programacion) === antes && !notas(w).length, NOMBRE[q] + ': un trabajo nuevo o cambiado solo se guarda con una fecha AAAA-MM-DD de verdad');
  }
  /* Una fila que ya está en la hoja con otra forma de fecha: nunca es de nadie para los códigos, y no tumba nada. */
  for (const f of ['9999-99-99', '2099-02-31', 'zzzz-zz-zz', HOY.slice(0, 9) + 'x']) {
    const w = M(); w.cx.schedWrite_(hoja(w).concat(fila('s50', f, 'ext', 'A')));
    const r = pide(w, 'ext', { action: 'getConfig' });
    ok(r.ok && r.data.schedules.length === 10 && !lleva(r.data, [C.A]).length && w.cx.codigoVigente_(r.data.codigos, 'Casa C', HOY, '') === C.C, 'una fila guardada con la fecha «' + f + '»: la pantalla abre, esa fila no da código y las demás sí');
    ok(pone(w, 'ana', 's2', 'eva', { hora: '12:00' }).ok && hoja(w).find(s => s.id === 's2').hora === '12:00', 'y con esa fila en la hoja el equipo sigue guardando lo suyo');
  }
  for (const rota of ['codEnFirme_', 'codEsDe_', 'codSuyos_', 'quincenaLlave_']) {
    const w = M(); lee(w, 'jefa'); w.cx[rota] = () => { throw new Error('rota'); };
    const r = pide(w, 'ext', { action: 'getConfig' });
    ok(r.ok && r.data.schedules.length === 9 && r.data.props.length === 6 && !lleva(r.data).length, 'si revisar un trabajo falla (' + rota + '), la pantalla abre y sale sin códigos');
  }
  let w = M(), r = pone(w, 'ana', 's6', 'ana', { fecha: dia(93) });
  ok(!r.ok && /días adelante/.test(r.error) && hoja(w).find(s => s.id === 's6').fecha === dia(1), 'quien no es administrador no cambia la ruta a más de 92 días');
  ok(pone(w, 'ana', 's6', 'ana', { fecha: dia(92) }).ok && pone(w, 'segundo', 's6', 'ana', { fecha: dia(200) }).ok && hoja(w).find(s => s.id === 's6').fecha === dia(200), 'hasta 92 días sí, y un administrador sin ese límite');
  w = M(); r = pone(w, 'ana', 's1', 'fantasma'); const r2 = pone(w, 'ana', 's1', 'ana', { vendorId: 'v999' });
  ok(!r.ok && !r2.ok && /equipo/.test(r.error) && hoja(w).find(s => s.id === 's1').vendorEmail === 'ana' + T && pone(w, 'ana', 's1', 'ana', { vendorEmail: '', vendorId: '' }).ok, 'quien no es administrador solo deja un trabajo a nombre de alguien del equipo, o sin nadie');
});
prueba('la nota no se llena', () => {
  const vacia = (n, d) => JSON.stringify(Object.fromEntries(Array.from({ length: n }, (_, i) => ['j' + i, { n: { aaaaaaaa: 'otro', bbbbbbbb: 'otro' }, o: {}, h: '' }])));
  let w = M(); pone(w, 'ext', 's1', 'ext'); w.cx.schedWrite_(hoja(w).filter(s => s.id !== 's1')); pone(w, 'ana', 's2', 'eva', { hora: '12:00' });
  ok(!notas(w).length, 'la nota de un trabajo que ya no está en la hoja se bota');
  w = M(); w.props['EPI_COD_NOTA_' + dia(2)] = vacia(90); w.props['EPI_COD_NOTA_' + dia(-5)] = '{}';
  let r = guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('s60', dia(2), 'ext', 'A')));
  ok(r.ok && Object.keys(JSON.parse(w.props['EPI_COD_NOTA_' + dia(2)])).length === 1 && !('EPI_COD_NOTA_' + dia(-5) in w.props), 'lo anotado de trabajos que no están en la hoja no ocupa lugar, y la nota de un día que ya pasó se borra');
  w = M(); const muchas = (n, a) => Array.from({ length: n }, (_, i) => fila('m' + a + i, dia(2), a, 'A', { propiedad: 'Lugar ' + a + ' ' + i }));
  r = guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(muchas(60, 'ext'))); const antes = JSON.stringify(w.hojas.Programacion);
  const r2 = guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('m99', dia(2), 'ext', 'A', { propiedad: 'Lugar 99' })));
  ok(r.ok && !r2.ok && /muchos cambios/.test(r2.error) && JSON.stringify(w.hojas.Programacion) === antes, 'una misma persona deja anotadas hasta 60 asignaciones por día: la siguiente no se le guarda');
  ok(guarda(w, 'ana', 'schedules', lee(w, 'ana').schedules.concat(fila('m98', dia(2), 'ana', 'B'))).ok && guarda(w, 'eva', 'schedules', lee(w, 'eva').schedules.concat(muchas(30, 'eva'))).ok && pone(w, 'eva', 's1', 'eva').ok
    && pone(w, 'ext', 's3', 'ext', { hora: '09:00' }).ok && guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('m97', dia(3), 'ext', 'A'))).ok,
    'y eso no frena a los demás, ni a esa persona en otro día o en lo que no cambia a quién le toca');
  ok(codPesa(w.props['EPI_COD_NOTA_' + dia(2)]) < 6000, 'lo que dos personas pueden dejar anotado en un día cabe en la nota');
  w = M(); for (let k = 2; k < 7; k++) guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(muchas(60, 'ext').map(s => Object.assign({}, s, { id: s.id + 'd' + k, fecha: dia(k) }))));
  r = guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('m96', dia(9), 'ext', 'A')));
  ok(hoja(w).length === 309 && !r.ok && /muchos cambios/.test(r.error) && guarda(w, 'ana', 'schedules', lee(w, 'ana').schedules.concat(fila('m95', dia(9), 'ana', 'B'))).ok, 'y hasta 300 entre todos los días; a los demás no los frena');
  /* Si aun así la nota de un día no cabe, nadie deja de guardar: ese día los códigos se piden con el botón. */
  w = M(); w.cx.schedWrite_(hoja(w).concat(Array.from({ length: 152 }, (_, i) => fila('z' + i, HOY, 'eva', 'A', { propiedad: 'Sitio ' + i }))));
  const I = w.cx.codIndice_(w.cx.epiVendors_()), eva = w.cx.codTokens_({ vendorEmail: 'eva' + T }, I)[0];
  w.props['EPI_COD_NOTA_' + HOY] = JSON.stringify(Object.fromEntries(Array.from({ length: 149 }, (_, i) => [w.cx.codTrabajo_({ propiedad: 'Sitio ' + i }), { n: { [eva]: 'otro' + i }, o: {}, h: '' }])));
  r = pone(w, 'ana', 's2', 'ana');
  ok(r.ok && hoja(w).find(s => s.id === 's2').vendorEmail === 'ana' + T && w.props['EPI_COD_NOTA_' + HOY] === '{"__todo":1}' && !lleva(lee(w, 'ext'), TODOS).length && bit(w).filter(f => /demasiados cambios de ruta/.test(f[2])).length === 1 && pone(w, 'eva', 's1', 'eva').ok,
    'con la nota de un día llena, el equipo sigue guardando; ese día ninguna asignación da códigos por sí sola y queda el aviso');
});
prueba('antes de la hoja y con el candado', () => {
  const w = M(), lock = w.cx.LockService.getScriptLock(), escribe = w.cx.schedWrite___base, pr = w.cx.PropertiesService, filas = lee(w, 'ext').schedules; let alEscribir = null, sinCandado = 0;
  w.cx.schedWrite___base = function () { alEscribir = { nota: notas(w).length, candado: lock.hasLock() }; return escribe.apply(this, arguments); };
  w.cx.PropertiesService = { getScriptProperties: () => { const a = pr.getScriptProperties(); return Object.assign({}, a, { setProperty: (k, v) => { if (/^EPI_COD_NOTA_/.test(k) && !lock.hasLock()) sinCandado++; a.setProperty(k, v); }, deleteProperty: k => { if (/^EPI_COD_NOTA_/.test(k) && !lock.hasLock()) sinCandado++; a.deleteProperty(k); } }); } };
  let r = guarda(w, 'ext', 'schedules', filas.map(s => (s.id === 's1' ? Object.assign({}, s, { vendorEmail: 'ext' + T }) : s)));
  ok(r.ok && alEscribir && alEscribir.nota === 1 && alEscribir.candado === true && sinCandado === 0 && !lock.hasLock(), 'el cambio se anota antes de escribir la hoja, con el candado puesto, y el candado se suelta al terminar');
  r = guarda(w, 'segundo', 'schedules', hoja(w).map(s => (s.id === 's1' ? Object.assign({}, s, { vendorEmail: 'eva' + T }) : s)));
  ok(r.ok && sinCandado === 0 && !lock.hasLock(), 'cuando guarda un administrador, la nota también se toca con el candado puesto');
  r = guarda(w, 'ext', 'schedules', [{ id: 's1', fecha: 'mala' }]); ok(!r.ok && !lock.hasLock(), 'si el guardado se rechaza, el candado también se suelta');
  /* Después de escribir, la nota se cuadra con lo que quedó en la hoja. */
  const m = M(), texto = m.cx.hojaTexto_; m.cx.hojaTexto_ = v => texto(v === 'eva' + T ? 'ext' + T : v);
  r = pone(m, 'ext', 's1', 'eva');
  ok(r.ok && hoja(m).find(s => s.id === 's1').vendorEmail === 'ext' + T && !lleva(lee(m, 'ext'), [C.A, C.B]).length, 'si la hoja guarda un dato distinto de como llegó, lo que quedó en la hoja es lo que queda anotado');
});
prueba('el aviso dice quién lo asignó', () => {
  const w = M(); pone(w, 'ext', 's1', 'ext'); pedir(w, 'ext', 'A');
  ok(w.van.length === 3 && w.van.every(x => /Se lo asignó sin un administrador\./.test(x.t) && !/Es uno de sus trabajos de hoy/.test(x.t)) && /se lo asignó sin un administrador/.test(bit(w).filter(f => f[1] === 'codigo')[0][2]), 'un trabajo que se puso sin un administrador no se presenta como suyo: el correo y la Bitácora lo dicen');
  w.van.length = 0; pedir(w, 'ext', 'C'); pedir(w, 'ext', 'B');
  ok(/Es uno de sus trabajos de hoy\./.test(w.van[0].t) && /No es uno de sus trabajos de hoy\./.test(w.van[3].t), 'el que le asignó un administrador sí, y el que no es suyo tampoco cambia');
});
prueba('el servidor reescribe la programación', () => {
  let w = M(); pone(w, 'ext', 's1', 'ext', { vendorId: 'v5' });
  w.cx.schedWrite_(hoja(w).map(s => (s.id === 's1' ? Object.assign({}, s, { id: 'hosp_1', vendorEmail: '', orden: 3, motivo: 'sync' }) : s)));
  ok(hoja(w).find(s => s.id === 'hosp_1').vendorId === 'v5' && !lleva(lee(w, 'ext'), [C.A]).length, 'si el servidor reescribe la fila y conserva a la persona, sigue anotada');
  w.cx.schedWrite_(hoja(w).map(s => (s.id === 'hosp_1' ? Object.assign({}, s, { vendorId: '', vendorEmail: 'EXT' + T.toUpperCase() }) : s)));
  ok(!lleva(lee(w, 'ext'), [C.A]).length, 'también si la deja solo con su correo, escrito de otra forma');
  w = M(); for (const a of ['ext', 'eva', 'ext', 'ana', 'ext', 'eva', 'ext', 'eva', 'ext', 'eva']) pone(w, 'ext', 's1', a);
  ok(!lleva(lee(w, 'ext'), [C.A]).length && pone(w, 'segundo', 's1', 'ext').ok && lleva(lee(w, 'ext'), [C.A]).length === 1, 'después de muchos cambios, cuando un administrador pone a esa persona en el trabajo, queda en firme');
  w = M(); pone(w, 'ext', 's1', 'ext'); pone(w, 'segundo', 's1', 'eva'); pone(w, 'segundo', 's1', 'ext');
  ok(lleva(lee(w, 'ext'), [C.A]).length === 1 && !notas(w).length, 'y la nota de ese trabajo se limpia');
  w = M(); pone(w, 'ext', 's1', 'ext'); pone(w, 'segundo', 's2', 'ana');
  ok(!lleva(lee(w, 'ext'), [C.A]).length, 'un administrador que guarda sin tocar ese trabajo no lo deja en firme');
  /* La sincronización conserva a la persona en un trabajo que cambió de día: la nota va con él. */
  w = M(); guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(fila('hosp_9', dia(2), 'ext', 'A', { vendorId: 'v5' })));
  const antes = hoja(w), despues = antes.map(s => (s.id === 'hosp_9' ? Object.assign({}, s, { fecha: HOY, vendorEmail: '' }) : s));
  w.cx.codHereda_(antes, despues); w.cx.schedWrite_(despues);
  ok(hoja(w).find(s => s.id === 'hosp_9').fecha === HOY && !lleva(lee(w, 'ext'), [C.A]).length && !w.cx.LockService.getScriptLock().hasLock(), 'si el servidor mueve de día un trabajo y conserva a la persona, sigue anotada en el día nuevo');
  w = M(); const a2 = hoja(w), d2 = a2.map(s => (s.id === 's3' ? Object.assign({}, s, { fecha: dia(1) }) : s)); w.cx.codHereda_(a2, d2); w.cx.schedWrite_(d2);
  ok(!notas(w).length, 'y un trabajo en firme que el servidor mueve de día no queda anotado');
});
prueba('la cuenta va con el candado', () => {
  const w = M(), cache = w.cx.CacheService.getScriptCache(); let puesto = 0, dentro = 0, fuera = 0;
  w.cx.LockService = Object.assign({}, w.cx.LockService, { getScriptLock: () => ({ waitLock() { puesto++; }, tryLock() { puesto++; return true; }, releaseLock() { puesto--; }, hasLock: () => puesto > 0 }) });
  w.cx.CacheService = { getScriptCache: () => Object.assign({}, cache, { put: (k, v, t) => { if (/^codp_/.test(k)) { if (puesto > 0) dentro++; else fuera++; } cache.put(k, v, t); } }) };
  const r = pedir(w, 'ana', 'B');
  ok(r.ok && r.data.codigo === C.B && dentro === 1 && fuera === 0 && puesto === 0, 'la cuenta de pedidos seguidos se lleva con el candado puesto, y el candado se suelta');
});

/* 6. La pantalla */
prueba('pantalla', () => {
  const src = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8');
  ok(/apiCall\("pedirCodigo"/.test(src) && /apiCall\("codigosPedidos"/.test(src) && /apiCall\("responderCodigo"/.test(src), 'la pantalla pide el código, mira sus pedidos y el administrador responde');
  ok(/Necesito un código/.test(src) && /Pedidos de código/.test(src), 'está el botón «Necesito un código» y, para el administrador, «Pedidos de código»');
  ok(/__sin/.test(src.slice(src.indexOf('async function svCodigos'), src.indexOf('async function svCodigos') + 600)), 'una pantalla que abrió sin los códigos no los guarda');
});

console.log(bien + ' bien'); process.exit(fallo);
