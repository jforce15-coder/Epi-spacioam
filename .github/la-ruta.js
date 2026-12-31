/* Prueba de La ruta (app.jsx), la pantalla de hoy de quien limpia. Corre las reglas de verdad, sacadas de app.jsx, con apartamentos
   y horas inventados y sin red. Revisa:
   1. qué dice cada fila según lo que contestó el servidor, lo que tocó la persona y la hora; «Debió salir» nunca sale como «Ya salió»;
   2. a cuál ir ahora, y en qué orden se ven;
   3. la acción de cada momento y el titular: lista vacía, ninguno libre todavía y turno terminado;
   4. lo que se guarda en el teléfono: solo hoy, sin códigos, montos ni notas, y se borra al salir.
   node .github/la-ruta.js [carpeta del repo] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const app = fs.readFileSync(path.join(DIR, 'app.jsx'), 'utf8'), HOY = '2026-12-30', gt = h => Date.parse(HOY + 'T' + h + ':00-06:00');
const saca = n => { const m = app.match(new RegExp('^function ' + n + '\\(.*(?:\\}$|[^]*?^\\})', 'm')); if (!m) throw new Error('no está ' + n + ' en app.jsx'); return m[0]; };
const desde = app.indexOf('var RUTA_ESTADO='), hasta = app.indexOf('var RUTA_DIB=');
if (desde < 0 || hasta < desde) throw new Error('no están las reglas de La ruta en app.jsx');

const guardado = {};
const localStorage = new Proxy({ getItem: k => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: k => { delete guardado[k]; } },
  { ownKeys: () => Object.keys(guardado), getOwnPropertyDescriptor: (t, k) => (k in guardado ? { value: guardado[k], enumerable: true, configurable: true } : undefined) });
const ctx = { console, localStorage, window: {} }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DIR, 'sched-engine.js'), 'utf8'), ctx);
ctx.SCHED = ctx.SCHED || ctx.SchedEngine; ctx.SCHED.hoyGT = () => HOY;
const constante = n => app.match(new RegExp('^(?:var|const) ' + n + ' *=.*$', 'm'))[0].replace(/^const/, 'var');
vm.runInContext([constante('CIERRE_HORA_ALERTA'), constante('CATS_CIERRE')].concat(['normalize', 'horaOk', 'horaGT', 'esCierre', 'cierresIndex', 'cierreDe', 'cierreHora', 'fillHourGT', 'horasDesdeRuta'].map(saca)).join('\n') + '\n' + app.slice(desde, hasta), ctx);

const A = 'Z10 - Ejemplo - 101', B = 'Z10 - Ejemplo - 102', C = 'Z13 - Prueba - 101', D = 'Z13 - Prueba - 7';
const prog = (id, propiedad, x) => Object.assign({ id, propiedad, fecha: HOY, tipo: 'Limpieza tradicional', hora: '11:00', vendorEmail: 'ana@prueba.test', codigoAcceso: '4321', notas: 'nota inventada', tarifa: 99 }, x || {});
const lista = (mias, reps) => ctx.rutaLista(mias, ctx.cierresIndex(reps || []), HOY);
const sal = (propiedad, estado, hora, texto) => ({ propiedad, estado, hora: hora || '11:00', texto: texto || 'texto del servidor' });
const tres = lista([prog('s1', A), prog('s2', B), prog('s3', C)]);
const filas = (salidas, o) => ctx.rutaFilas(Object.assign({ lista: tres, salidas, ruta: null, pasos: {}, cola: [], hm: '09:00' }, o || {}));
const est = f => f.map(x => x.est).join();

/* 1 · qué dice cada fila */
ok(est(filas([sal(A, 'ya_salio', '08:05'), sal(B, 'por_salir'), sal(C, 'hay_huesped', '08:30')])) === 'ya_salio,por_salir,hay_huesped', 'cada fila muestra el estado que decidió el servidor');
ok(filas([sal(A, 'ya_salio', '08:05', 'Lo avisó recepción')])[0].texto === 'Lo avisó recepción' && filas([sal(A, 'ya_salio', '08:05')])[0].hora === '08:05', 'con su texto y su hora');
ok(est(filas([sal(A, 'por_salir', '11:00')], { hm: '11:00' })).split(',')[0] === 'debio_salir' && est(filas([sal(A, 'por_salir', '13:00')], { hm: '12:59' })).split(',')[0] === 'por_salir', 'sin señal, al pasar su hora dice «Debió salir» y nunca «Ya salió»');
ok(/toca antes de entrar/.test(filas([sal(A, 'por_salir')], { hm: '11:30' })[0].texto), '«Debió salir» pide tocar antes de entrar');
ok(filas(null)[0].est === 'sin_dato' && /toca antes/.test(filas(null)[0].texto), 'si el servidor no ha contestado, no afirma nada');
ok(filas([sal(B, 'por_salir')], { ruta: ['z10ejemplo101', 'z10ejemplo102', 'z13prueba101'] })[0].est === 'sin_salida' && filas([sal(B, 'por_salir')], { ruta: ['z10ejemplo102'] })[0].est === 'sin_dato', '«Sin salida hoy» solo si el servidor la tiene en su ruta; si no, no se afirma');
const toco = (senal, h, prop) => ({ cola: [{ propiedad: prop || A, senal, ts: gt(h) }] });
ok(filas([sal(A, 'debio_salir')], toco('vacio', '08:40'))[0].est === 'ya_salio' && filas([sal(A, 'ya_salio')], toco('hay_alguien', '08:40'))[0].est === 'hay_huesped' && filas([sal(A, 'ya_salio')], toco('hay_alguien', '08:40'))[0].espera, 'lo que tocó sin señal se ve ya, y dice que está esperando');
ok(filas([sal(A, 'ya_salio')], toco('hay_alguien', '08:40'))[2].est === 'sin_salida', 'y solo en ese apartamento, aunque otro edificio tenga el mismo número');
ok(filas([sal(A, 'ya_salio')], { pasos: { s1: { n: 2, ts: gt('08:20') } } })[0].est === 'limpiando' && filas([sal(A, 'ya_salio')], { pasos: { s1: { n: 2, ts: gt('08:20') } } })[0].texto === 'Empezaste a las 8:20\u00a0a.\u00a0m.', 'ya adentro, dice que está limpiando y desde cuándo');
const vuelve = filas([sal(A, 'hay_huesped')], { pasos: { s1: { n: 2, ts: gt('08:20') } } })[0];
ok(vuelve.est === 'hay_huesped' && vuelve.n === 1, 'si avisan que hay alguien, deja de decir «limpiando» y vuelve a la puerta');
ok(filas([], { pasos: { s1: { n: 0, ts: gt('08:20'), hay: true } } })[0].est === 'hay_huesped', 'donde hoy no sale nadie, «todavía hay alguien» también se respeta');
const hecha = lista([prog('s1', A), prog('s2', B)], [{ id: 'r1', categoria: 'Limpieza tradicional', fecha: HOY, propiedad: A, reportadoPor: 'ana@prueba.test', createdAt: gt('10:42') }]);
ok(hecha[0].hecha === '10:42' && hecha[1].hecha === '' && est(ctx.rutaFilas({ lista: hecha, salidas: [sal(A, 'hay_huesped'), sal(B, 'por_salir')], pasos: {}, cola: [], hm: '10:50' })) === 'listo,por_salir', '«Listo» sale del formulario guardado, y nada lo cambia');
ok(filas([sal(A, 'ya_salio')], { pasos: { s1: { n: 3, ts: gt('08:20') } } })[0].est !== 'listo', 'tocar «Terminé de limpiar» no la da por lista: faltan las fotos');
ok(filas([{ propiedad: 'z10 – ejemplo – 101', estado: 'ya_salio', hora: '08:05', texto: 'x' }])[0].est === 'ya_salio', 'el nombre se reconoce aunque venga escrito con otros guiones o mayúsculas');

/* 2 · a cuál ir ahora */
const va = (s, o) => { const f = ctx.rutaAhora(filas(s, o)); return f ? f.id : null; };
ok(va([sal(A, 'por_salir'), sal(B, 'ya_salio'), sal(C, 'ya_salio')]) === 's2', 'el primero que ya quedó libre, en el orden de la ruta');
ok(va([sal(A, 'debio_salir'), sal(B, 'por_salir', '13:00'), sal(C, 'ya_salio')], { hm: '12:00' }) === 's3', '«Ya salió» va antes que «Debió salir»');
ok(va([sal(A, 'por_salir'), sal(B, 'hay_huesped'), sal(C, 'por_salir')]) === null, 'si ninguno está libre, no manda a nadie');
ok(va([sal(A, 'ya_salio'), sal(B, 'ya_salio'), sal(C, 'por_salir')], { lista: lista([prog('s1', A), prog('s2', B, { entradaHoy: true }), prog('s3', C)]) }) === 's2', 'entre dos libres, primero donde entra alguien hoy');
ok(va([sal(A, 'ya_salio'), sal(B, 'ya_salio'), sal(C, 'ya_salio')], { pasos: { s3: { n: 2, ts: 5 } } }) === 's3', 'la que ya empezó sigue siendo la de ahora');
ok(va([sal(A, 'ya_salio'), sal(B, 'ya_salio'), sal(C, 'ya_salio')], { pasos: { s1: { n: 3, ts: 5 }, s2: { n: 1, ts: 9 } } }) === 's2', 'con dos empezadas, la última que tocó');
ok(va(null) === null && va(null, { hm: '11:00' }) === 's1', 'sin respuesta del servidor, espera a las 11:00 y sigue el orden');
ok(filas([sal(A, 'por_salir'), sal(B, 'por_salir'), sal(C, 'ya_salio')]).map(f => f.id).join() === 's1,s2,s3', 'las reglas no cambian el orden de la ruta');
const orden = (s, o) => { const f = filas(s, o); return ctx.rutaOrden(f, ctx.rutaAhora(f)).map(x => x.id).join(); };
ok(orden([sal(A, 'por_salir', '11:00'), sal(B, 'por_salir', '13:00'), sal(C, 'ya_salio', '08:20')]) === 's3,s1,s2', 'en pantalla, la de ahora va primero y las demás por su hora');
ok(orden([sal(A, 'por_salir', '13:00'), sal(B, 'por_salir', '11:00'), sal(C, 'por_salir', '11:00')]) === 's2,s3,s1', 'si ninguna está libre, por hora; con la misma hora, en el orden de la ruta');

/* 3 · la acción y el titular */
const acc = (n, estado) => ctx.rutaAccion(filas([sal(A, estado || 'ya_salio')], { pasos: { s1: { n, ts: 1 } } })[0]);
ok([0, 1, 2, 3].map(n => acc(n).hace).join() === 'voy,vacio,limpio,fotos' && ctx.rutaAccion(ctx.rutaFilas({ lista: hecha, salidas: [], pasos: {}, cola: [], hm: '10:50' })[0]) === null, 'una acción por momento, y ninguna cuando está lista');
ok(acc(0).suave === false && acc(0, 'por_salir').suave === true && acc(0, 'hay_huesped').suave === true, 'el botón fuerte es solo para donde ya se puede ir');
ok(['00:05', '08:20', '12:00', '13:00', '23:59', '', 'x'].map(ctx.rutaHora).join('|').replace(/\u00a0/g, ' ') === '12:05 a. m.|8:20 a. m.|12:00 p. m.|1:00 p. m.|11:59 p. m.||', 'las horas se ven en 12, con a. m. y p. m.');
ok(filas([sal(A, 'por_salir', '13:00')])[0].texto === 'Sale a la 1:00\u00a0p.\u00a0m.' && filas([sal(A, 'por_salir', '13:00')])[0].hora === '13:00', '«a la 1:00» y no «a las 1:00»; por dentro sigue en 24 para comparar');
const tit = (s, o) => { const f = filas(s, o); return ctx.rutaTitular(f, ctx.rutaAhora(f)); };
ok(tit([sal(A, 'ya_salio')]) === 'Ahora ve a Ejemplo 101' && tit([sal(A, 'ya_salio')], { pasos: { s1: { n: 1, ts: 1 } } }) === 'Vas a Ejemplo 101' && tit([sal(A, 'ya_salio')], { pasos: { s1: { n: 2, ts: 1 } } }) === 'Estás en Ejemplo 101', 'el titular dice a cuál ir, con su edificio');
ok(tit([sal(A, 'por_salir', '12:00'), sal(B, 'por_salir', '11:00'), sal(C, 'hay_huesped', '08:00')]) === 'Todavía no hay uno libre. El primero, a las 11:00\u00a0a.\u00a0m.', 'si ninguno está libre, dice a qué hora sale el primero');
ok(tit([sal(A, 'hay_huesped'), sal(B, 'hay_huesped'), sal(C, 'hay_huesped')]) === 'Todavía hay alguien adentro. Espera un momento', 'si en todos hay alguien, lo dice');
ok(tit([], { lista: [] }) === 'Hoy no tienes limpiezas' && ctx.rutaTitular(ctx.rutaFilas({ lista: [hecha[0]], salidas: [], pasos: {}, cola: [], hm: '12:00' }), null) === 'Terminaste por hoy. ¡Gracias!', 'lista vacía y turno terminado');
ok(['Apto', 'Edificio - 5', 'Z1 - Un edificio con un nombre muy largo - Torre 2 - 1508'].map(p => ctx.rutaNombre(p).todo).every(Boolean) && ctx.rutaNombre(C).chico === 'Prueba', 'cualquier forma de escribir el apartamento tiene nombre');

/* Un toque que el servidor rechaza siempre se dice. */
const notas = vm.runInNewContext('(' + app.match(/^var RUTA_NOTA=(\{.*\});/m)[1] + ')'), srv = fs.readFileSync(path.join(DIR, 'apps-script', 'salidareal.js'), 'utf8');
const anota = srv.match(/^function srAnotar_\([^]*?^\}/m)[0], rechazos = [...new Set([...anota.matchAll(/\bno\("(\w+)"\)/g)].map(m => m[1]))];
ok(['fecha', 'sin_salida', 'permiso', 'demasiadas', 'fila'].every(e => rechazos.includes(e) && /guardó|ruta/.test(notas[e] || '')), 'un toque rechazado tiene su aviso: fecha, sin salida, permiso, demasiadas y fila');
ok(!!notas.otra && /if\(!r\.ok\) setNota\(RUTA_NOTA\[r\.error\]\|\|RUTA_NOTA\.otra\)/.test(app), 'y cualquier otro rechazo también se dice');

/* 4 · lo que se guarda en el teléfono */
ok(lista([prog('s1', A), prog('s2', B, { fecha: '2026-12-31' }), prog('s3', C, { tipo: 'Mantenimiento' }), prog('s4', D, { tipo: 'Limpieza profunda' })]).map(x => x.id).join() === 's1,s4', 'solo las limpiezas de hoy: ni mañana ni mantenimiento');
ok(!/4321|nota inventada|99|prueba\.test/.test(JSON.stringify(tres)), 'sin códigos, notas, montos ni correos');
const o = ctx.RutaDia.nuevo(HOY); o.lista = tres; ctx.RutaDia.guardar('v1', o); guardado.otra = 'se queda';
ok(ctx.RutaDia.leer('v1').lista.length === 3 && ctx.RutaDia.leer('v2') === null, 'la copia es de cada quien');
o.dia = '2026-12-29'; ctx.RutaDia.guardar('v1', o); ok(ctx.RutaDia.leer('v1') === null, 'la de ayer no vale');
ctx.RutaDia.limpiar(); ok(Object.keys(guardado).join() === 'otra', 'y se borra al salir, sin tocar lo demás');
process.exit(fallo);
