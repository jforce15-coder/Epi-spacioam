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
  ok(igual(y('ana'), { recibe: 'todos', cambia: false, pide: true, externo: false, pedidos: 0 }) && igual(y('ext'), { recibe: 'pedidos', cambia: false, pide: true, externo: true, pedidos: 0 }) && igual(y('segundo'), { recibe: 'todos', cambia: true, pide: true, externo: false, pedidos: 0 })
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
  for (const [q, suyas, ajenos] of [['ana', ['s1', 's4', 's6', 's8'], [C.B, C.C, C.E]], ['eva', ['s2', 's5', 's9'], [C.A, C.C, C.D, C.M]]]) {
    const c = lee(w, q), mias = ruta().filter(s => suyas.includes(s.id));
    ok(!lleva(c, ajenos).length, 'encendido, ' + NOMBRE[q] + ': no recibe códigos de trabajos que no son suyos');
    ok(mias.every(s => vig(c.codigos, s, c.schedules.find(x => x.id === s.id).codigoAcceso) === vig(codigos(), s, s.codigoAcceso)) && mias.some(s => vig(codigos(), s, s.codigoAcceso)), 'encendido, ' + NOMBRE[q] + ': en cada trabajo suyo ve el mismo código que antes');
    ok(c.codigosYo.recibe === 'suyos' && c.codigos.__sin === 1 && c.schedules.length === ruta().length, 'encendido, ' + NOMBRE[q] + ': la programación llega entera y la pantalla sabe que trae solo lo suyo');
  }
  ok(vig(lee(w, 'ana').codigos, ruta()[7], lee(w, 'ana').schedules[7].codigoAcceso) === '' && vig(lee(w, 'ana').codigos, ruta()[3], lee(w, 'ana').schedules[3].codigoAcceso) === C.D, 'encendido: el código viejo de la ficha no revive donde ya hubo otro, y sigue donde nunca lo hubo');
  ok(!lleva(lee(w, 'ext')).length && lee(w, 'ext').codigosYo.recibe === 'pedidos', 'encendido, proveedor externo: igual que apagado, ninguno sin pedido aprobado');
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
    ok(n === 3 && [C.A, C.D].every(c => de('ana').includes(c)) && de('eva').includes(C.B) && !de('ana').includes(C.B) && !de('ana').includes(C.E2), 'el correo de la ruta lleva a cada persona del equipo el código de sus trabajos' + (enc ? ' (con la etapa 2 encendida)' : ''));
    ok(de('ext').includes('Casa C') && !lleva(de('ext')).length, 'al proveedor externo la ruta le llega con sus trabajos y sin códigos' + (enc ? ' (con la etapa 2 encendida)' : ''));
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
    ok(y.externo === true && y.recibe === 'pedidos' && !lleva(lee(w, 'ana')).length && r.ok && r.data.estado === 'espera' && !lleva(r).length, 'una ficha con tipo ' + JSON.stringify(t) + ' no es «interno»: no recibe ningún código por sí sola y su pedido espera el sí');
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
const pone = (w, q, id, a, mas) => guarda(w, q, 'schedules', (q && q !== 'robot' && !ADMIN.includes(q) ? lee(w, q).schedules : hoja(w)).map(s => (s.id === id ? Object.assign({}, s, { vendorEmail: a + T }, mas) : s)));
const nada = (w, q) => { const c = [lee(w, q), lee(w, q, { slim: 1 }), pide(w, q, { action: 'getHeavy' }), verPedidos(w, q)]; return !lleva(c).length && c[0].schedules.length === hoja(w).length; };
prueba('proveedor externo: solo con pedido aprobado', () => {
  let w = M(); lee(w, 'jefa'); w.cx.svWrite_({ [HOY]: [{ id: 'v1', ts: 1, autor: 'x', motivo: 'm', n: 2, filas: ruta().slice(2, 5) }] });
  ok(nada(w, 'ext') && lee(w, 'ext').codigosYo.recibe === 'pedidos' && lee(w, 'ext').schedules.find(s => s.id === 's3').vendorEmail === 'ext' + T,
    'un trabajo que le asignó un administrador no le da el código: ve su ruta, sin ningún código');
  ok(pone(w, 'segundo', 's1', 'ext').ok && pone(w, 'jefa', 's4', 'ext').ok && pone(w, 'robot', 's2', 'ext').ok && nada(w, 'ext'), 'aunque un administrador o el robot le asignen más trabajos');
  w = M(); let r = pone(w, 'ext', 's1', 'ext');
  ok(r.ok && hoja(w).find(s => s.id === 's1').vendorEmail === 'ext' + T && nada(w, 'ext'), 'si se pone él mismo en un trabajo, se guarda como siempre y tampoco recibe el código');
  /* Nada de lo que pase después con la programación cambia lo que recibe. */
  ok(guarda(w, 'segundo', 'schedules', hoja(w)).ok && guarda(w, 'jefa', 'schedules', lee(w, 'ext').schedules).ok && nada(w, 'ext') && igual(hoja(w).map(s => s.codigoAcceso), ruta().map(s => s.codigoAcceso)),
    'un administrador que vuelve a guardar la programación, también desde una pantalla que abrió sin códigos, no cambia nada');
  w.cx.schedWrite_(hoja(w).map(s => Object.assign({}, s, { orden: 2, motivo: 'servidor' }))); w.cx.saveConfig('schedules', hoja(w));
  ok(nada(w, 'ext'), 'un guardado del servidor tampoco');
  w.cx.schedWrite_(hoja(w).concat([fila('s20', dia(-1), 'ext', 'A'), fila('s21', dia(-3), 'ext', 'B'), fila('hosp_7', HOY, 'ext', 'B', { vendorId: 'v5' }), fila('hosp_8', dia(1), 'ext', 'D', { vendorId: 'v5', vendorEmail: '' })]));
  ok(nada(w, 'ext') && hoja(w).length === 13, 'ni una fila con fecha pasada, ni una que llegó de la sincronización');
  for (const f of ['9999-99-99', 'zzzz-zz-zz', HOY + '|x']) { const m = M(); m.cx.schedWrite_(hoja(m).concat(fila('s50', f, 'ext', 'A'))); ok(nada(m, 'ext') && nada(m, 'nadie'), 'ni una fila con la fecha «' + f + '»: la pantalla abre y sale sin códigos'); }
  /* Solo el pedido que un administrador aprobó hoy, y solo esa propiedad. */
  w = M(); const id = pedir(w, 'ext', 'C').data.id;
  ok(nada(w, 'ext') && lee(w, 'ext').codigosYo.pedidos === 1, 'mientras espera el sí no le llega por ningún lado, aunque sea de su ruta');
  responde(w, 'segundo', id, true); let c = lee(w, 'ext'), l = verPedidos(w, 'ext');
  ok(l.data.pedidos.length === 1 && l.data.pedidos[0].codigo === C.C && igual(lleva(l), [C.C]) && !lleva([c, lee(w, 'ext', { slim: 1 }), pide(w, 'ext', { action: 'getHeavy' })]).length && c.codigosYo.pedidos === 1,
    'con el sí lo ve en su pedido, solo el de esa propiedad; la programación sigue llegando sin códigos');
  ok(pedir(w, 'ext', 'B').data.estado === 'espera' && igual(lleva(verPedidos(w, 'ext')), [C.C]) && !lleva(verPedidos(w, 'ana')).length, 'otra propiedad se pide aparte, y nadie más ve ese pedido');
  const p = JSON.parse(w.props.EPI_COD_PEDIDOS); p.forEach(x => { x.fecha = dia(-1); }); w.props.EPI_COD_PEDIDOS = JSON.stringify(p);
  ok(!verPedidos(w, 'ext').data.pedidos.length && nada(w, 'ext') && pedir(w, 'ext', 'C').data.estado === 'espera', 'el sí vale solo ese día: al siguiente no lo ve y lo pide de nuevo');
  w = M(); const id2 = pedir(w, 'ext', 'B').data.id; responde(w, 'segundo', id2, true);
  const correo = w.van[w.van.length - 1];
  ok(correo.a === 'ext' + T && /«Necesito un código»/.test(correo.t) && /tu pedido con el código/.test(correo.t) && !lleva(correo).length, 'el correo del sí dice dónde está el código (en la tarjeta «Necesito un código») y no lo lleva');
  const src = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8');
  ok(/Tus pedidos de hoy/.test(src) && /EPI_COD\.pedidos>0/.test(src) && /Pídelo con «Necesito un código»/.test(src), 'la tarjeta trae y muestra los pedidos de hoy al abrir, y en cada trabajo le dice que lo pida con el botón');
});
prueba('el aviso al administrador', () => {
  const w = M(); pedir(w, 'ext', 'C'); pedir(w, 'ext', 'B');
  ok(w.van.length === 6 && w.van.slice(0, 3).every(x => /\nHoy aparece en la ruta de esa propiedad\. Revisa que lo hayas puesto tú\.\n/.test(x.t)) && w.van.slice(3).every(x => /\nHoy no aparece en la ruta de esa propiedad\.\n/.test(x.t)) && !w.van.some(x => /sus trabajos de hoy/.test(x.t)),
    'de un proveedor externo, el correo dice si hoy aparece en la ruta de esa propiedad y pide revisarlo; no dice que el trabajo es suyo');
  const b = bit(w).filter(f => f[1] === 'codigo').map(f => f[2]);
  ok(/\(hoy aparece en la ruta de esa propiedad\)/.test(b[0]) && /\(hoy no aparece en la ruta de esa propiedad\)/.test(b[1]), 'y la Bitácora dice lo mismo');
  const m = M(); pedir(m, 'ana', 'A'); pedir(m, 'ana', 'B');
  ok(/\nEs uno de sus trabajos de hoy\.\n/.test(m.van[0].t) && /\nNo es uno de sus trabajos de hoy\.\n/.test(m.van[3].t) && !m.van.some(x => /aparece en la ruta/.test(x.t)), 'de alguien del equipo, el correo queda como estaba');
});
prueba('la medición cuenta lo que el proveedor externo tiene que pedir', () => {
  const mide = w => pide(w, 'jefa', { action: 'codigosMedicion' }).data;
  let w = M(); lee(w, 'ext'); lee(w, 'ext'); lee(w, 'ext', { slim: 1 });
  ok(mide(w).externoSin === 1 && mide(w).lecturas === 0 && !bit(w).length, 'un trabajo de hoy con código que no le llegó: se cuenta una vez, solo el número');
  w = M(); w.cx.schedWrite_(hoja(w).concat([fila('s22', dia(1), 'ext', 'A'), fila('s23', HOY, 'ext', 'F'), fila('s24', dia(3), 'ext', 'B'), fila('s25', 'zzzz', 'ext', 'B')])); lee(w, 'ext');
  ok(mide(w).externoSin === 2, 'cuenta los de hoy y mañana que usan código');
  w = M({ props: { EPI_CODIGOS_POR_TRABAJO: '1' } }); lee(w, 'ext'); ok(mide(w).externoSin === 1, 'con la etapa 2 encendida sigue contando');
});
prueba('guardar la ruta', () => {
  /* Quien no es administrador guarda la programación como siempre; lo único que no cambia es el código de cada fila. */
  const w = M();
  ok(pone(w, 'ana', 's6', 'ana', { fecha: dia(200) }).ok && hoja(w).find(s => s.id === 's6').fecha === dia(200) && pone(w, 'eva', 's2', 'alguien', { vendorId: 'v999' }).ok && hoja(w).find(s => s.id === 's2').vendorId === 'v999'
    && guarda(w, 'ext', 'schedules', lee(w, 'ext').schedules.concat(Array.from({ length: 80 }, (_, i) => fila('m' + i, dia(2), 'ext', 'A')))).ok && hoja(w).length === 89,
    'cambia fechas, personas y agrega trabajos sin límites nuevos');
  ok(Object.keys(w.props).filter(k => /^EPI_COD/.test(k) && !/^EPI_COD_(MEDICION|PEDIDOS)$/.test(k)).length === 0 && !w.cx.LockService.getScriptLock().hasLock(), 'y guardar la ruta no anota nada sobre los códigos en las Propiedades ni deja un candado puesto');
  ok(pone(w, 'ana', 's4', 'ana', { codigoAcceso: 'OTRO-999' }).ok && hoja(w).find(s => s.id === 's4').codigoAcceso === C.D && hoja(w).filter(s => /^m/.test(s.id)).every(s => s.codigoAcceso === ''), 'el código de cada fila sigue siendo el guardado');
});
prueba('una fila que falla no tumba la lectura', () => {
  for (const f of ['9999-99-99', '2099-02-31', 'zzzz-zz-zz', HOY.slice(0, 9) + 'x']) {
    const w = M({ props: { EPI_CODIGOS_POR_TRABAJO: '1' } }); w.cx.schedWrite_(hoja(w).concat(fila('s50', f, 'ana', 'B')));
    const r = pide(w, 'ana', { action: 'getConfig' });
    ok(r.ok && r.data.schedules.length === 10 && !lleva(r.data, [C.B]).length && w.cx.codigoVigente_(r.data.codigos, 'Casa A', HOY, '') === C.A, 'etapa 2 encendida, una fila guardada con la fecha «' + f + '»: la pantalla abre, esa fila no da código y las demás sí');
  }
  for (const rota of ['codEsDe_', 'codSuyos_', 'quincenaLlave_']) {
    const w = M({ props: { EPI_CODIGOS_POR_TRABAJO: '1' } }); lee(w, 'jefa'); w.cx[rota] = () => { throw new Error('rota'); };
    const r = pide(w, 'ana', { action: 'getConfig' });
    ok(r.ok && r.data.schedules.length === 9 && r.data.props.length === 6 && !lleva(r.data).length, 'etapa 2 encendida, si revisar un trabajo falla (' + rota + '): la pantalla abre y sale sin códigos');
  }
});
prueba('la respuesta de un guardado', () => {
  const src = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8');
  const deLaApp = [...src.matchAll(/saveConfigItem\("([A-Za-z_0-9]+)"/g)].map(m => (m[1] === 'pin' ? 'adminpin' : m[1]));
  const CLAVES = [...new Set(deLaApp.concat(['schedules', 'schedvers', 'props', 'codigos', 'vendors', 'vendors_2', 'vendors_n', 'adelantos', 'nomAjustes', 'regSol', 'notifprefs', 'pagos_anulados', 'adminpin', 'company', 'una_clave_nueva']))];
  ok(deLaApp.length >= 15 && CLAVES.includes('schedvers') && CLAVES.includes('swaps'), 'la prueba recorre todas las claves que la app guarda (' + CLAVES.length + ')');
  const version = (id, f) => ({ id, ts: id === 'v1' ? 1 : 2, autor: 'x', motivo: 'm', n: f.length, filas: f });
  const mundoCon = o => { const w = M(o); w.cx.svWrite_({ [HOY]: [version('v1', ruta().slice(3, 5))] }); return w; };
  const valor = (w, q, k) => {
    const c = lee(w, q);
    if (k === 'schedvers') return { [HOY]: [version('v2', [fila('s1', HOY, 'ana', 'A', { codigoAcceso: 'OTRA-111' })])] };
    if (k === 'vendors_n') return 1;
    return k in c ? c[k] : k === 'una_clave_nueva' ? [{ id: 1, codigoAcceso: 'OTRA-222' }] : [];
  };
  const limpia = r => !lleva(r).length && !/OTRA-/.test(JSON.stringify(r)) && !/"(codigoAcceso|permCode|codigo)":"[^"]/.test(JSON.stringify(r)) && !/"codigos":\{(?!"__sin":1\})/.test(JSON.stringify(r));
  const PAPELES = [['ext', {}], ['nadie', {}], ['otraapp', {}], ['baja', {}], ['', {}], ['ana', { props: { EPI_CODIGOS_POR_TRABAJO: '1' } }]];
  for (const [q, o] of PAPELES) {
    const mal = [];
    for (const k of CLAVES) { const w = mundoCon(o), r = guarda(w, q, k, valor(w, q, k)); if (!limpia(r)) mal.push(k); }
    ok(!mal.length, (q === 'ana' ? 'técnica con «cada quien sus códigos» encendido' : NOMBRE[q]) + ': guardar cualquier clave responde sin ningún código' + (mal.length ? ' → ' + mal.join(', ') : ''));
  }
  /* Por diseño: una clave que mañana responda con códigos, en la forma que sea, sale por el mismo filtro. */
  const rara = () => ({ saved: true, hist: { [HOY]: [version('v1', ruta().slice(3, 5))] }, lista: [{ id: 1, codigoAcceso: C.A }], codigos: codigos(), texto: JSON.stringify([{ codigoAcceso: C.B }]), roto: '{"codigoAcceso":"' + C.D, hondo: { a: { b: [{ c: { permCode: C.C, codigo: C.E } }] } } });
  for (const [q, o] of PAPELES) { const w = M(o); w.cx.saveConfigSegunPapel_ = rara; const r = guarda(w, q, 'una_clave_nueva', []); ok((q ? r.ok && r.data.saved === true && r.data.lista[0]._sc === 1 && r.data.hist[HOY][0].filas.length === 2 : !r.ok || limpia(r)) && limpia(r), (q === 'ana' ? 'técnica con «cada quien sus códigos» encendido' : NOMBRE[q]) + ': una respuesta nueva con códigos en cualquier forma sale sin ellos'); }
  for (const q of ['ana', 'eva', 'segundo', 'jefa', 'robot']) { const w = M(); w.cx.saveConfigSegunPapel_ = rara; const r = guarda(w, q, 'una_clave_nueva', []); ok(r.ok && igual(r.data, rara()), NOMBRE[q] + ': recibe la respuesta entera, como siempre'); }
  const w = mundoCon(), r = guarda(w, 'ana', 'schedvers', valor(w, 'ana', 'schedvers'));
  ok(r.ok && lleva(r.data, [C.D, C.E2]).length === 2 && igual(guarda(M(), 'ext', 'schedules', lee(M(), 'ext').schedules).data.saved, true), 'quien recibe todos los códigos sigue viendo el historial que devuelve el guardado, y una respuesta sin códigos sale tal cual');
});
prueba('una ficha sin número no pide', () => {
  for (const [como, f] of [['sin número', l => { delete ficha(l, 'v5').id; }], ['con el número vacío', l => { ficha(l, 'v5').id = ' '; }], ['sin número, como otra', l => { delete ficha(l, 'v5').id; delete ficha(l, 'v3').id; }]]) {
    const w = conEquipo(f), r = pedir(w, 'ext', 'B');
    ok(!r.ok && /ficha/.test(r.error) && !w.props.EPI_COD_PEDIDOS && !w.van.length && !lleva(r).length, 'una ficha ' + como + ': el pedido de código se niega y no queda nada anotado');
  }
  const w = conEquipo(l => { delete ficha(l, 'v5').id; delete ficha(l, 'v3').id; });
  ok(!pedir(w, 'ana', 'B').ok && pedir(w, 'eva', 'B').data.codigo === C.B && pedir(w, 'segundo', 'B').data.codigo === C.B, 'a quien sí tiene su número, y a un administrador, no los frena');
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
