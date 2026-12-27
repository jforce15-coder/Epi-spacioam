/* Lo que llega del teléfono: reportes, archivos y notas de bitácora (apps-script/reportes.js). Con los mismos dobles de
   permisos-equipo.js: carga TODO el Apps Script, entra por route() y no toca la red.
   node .github/reportes-equipo.js [carpeta] */
const { mundo, EQUIPO, ROBOT } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const prueba = (m, f) => { try { f(); } catch (e) { fallo = 1; console.log('::error::' + m + ': ' + e.message); } }, igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const COL = mundo().cx.COLS, HOY = Date.now(), DIA = new Date(HOY - 216e5).toISOString().slice(0, 10), T = '@prueba.test';
const REP = mas => Object.assign({ id: HOY, createdAt: HOY, propiedad: 'Casa 1', fecha: '2026-12-01', categoria: 'Limpieza tradicional', reportadoPor: 'ana' + T, descripcion: 'd', comentarios: '', total: '40', paid: false, pagadoPor: 'Spacio AM', fotoAntes: [], fotoDespues: [], factura: null, qaStatus: 'pendiente' }, mas);
const M = (filas, o) => { const w = mundo(Object.assign({ cfg: [['vendors', JSON.stringify(EQUIPO().map(v => Object.assign(v, { tarifaLimpieza: 40 })))], ['vendors_n', '1'], ['company', '{}'], ['props', JSON.stringify([{ name: 'Casa 1' }, { name: 'Casa 2', tarifaEspecial: 90 }])]] }, o));
  w.hojas.Reportes = [COL.slice(), ...(filas || []).map(r => COL.map(c => (r[c] == null ? '' : typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c])))]; w.subidos = [];
  const carpeta = n => ({ createFile: b => { w.subidos.push([n, b.nombre, b.mime]); return { setSharing() {}, getId: () => 'f' + w.subidos.length }; }, getFoldersByName: x => ({ hasNext: () => x === 'Limpieza', next: () => carpeta(x) }), createFolder: x => carpeta(x) });
  w.cx.DriveApp = { getFolderById: () => carpeta(''), Access: {}, Permission: {} }; w.cx.Utilities.base64Decode = t => t; const nb = w.cx.Utilities.newBlob; w.cx.Utilities.newBlob = (b, mime, nombre) => (nombre === undefined ? nb(b) : { nombre, mime });
  return w; };
const manda = (w, q, r, mas) => w.pide(q, Object.assign({ action: 'saveReport', data: r }, mas)), robot = { robot: ROBOT };
const fila = (w, id) => { const f = w.hojas.Reportes.find(x => String(x[0]) === String(id)); return f && Object.fromEntries(COL.map((c, i) => [c, f[i]])); }, filas = w => w.hojas.Reportes.length - 1;

/* 1. La cuenta: solo números por día */
prueba('cuenta', () => {
  const w = M(), cuenta = (q, m) => w.pide(q, Object.assign({ action: 'cuentaEnvios' }, m)), foto = { action: 'uploadFile', b64: 'data:image/jpeg;base64,AA', name: 'a-' + HOY + '-0.jpg', mime: 'image/jpeg', subfolder: '' };
  manda(w, '', REP()); manda(w, '', REP()); manda(w, 'ana', REP({ id: 2 })); manda(w, '', REP({ id: 3 }), robot); w.pide('', foto); w.pide('ana', foto); w.pide('', { action: 'logEvento', tipo: 'error', detalle: 'x', usuario: 'y' });
  const r = cuenta('jefa'); ok(r.ok && igual(r.data.dias, { [DIA]: { reporte_sin: 1, reporte_con: 1, reporte_robot: 1, archivo_sin: 1, archivo_con: 1, nota_sin: 1 } }), 'un reporte cuenta una vez, con sesión y sin ella por separado → ' + JSON.stringify(r.data));
  ok(!/prueba|Casa|ana/.test(w.props.EPI_ENVIOS), 'solo guarda números y el día'); ok(cuenta('', robot).ok, 'la puede pedir el robot del Hub');
  for (const q of ['ana', 'eva', 'segundo']) ok(!cuenta(q).ok, q + ' no la pide'); ok(cuenta('').error === 'session', 'sin sesión tampoco');
  w.props.EPI_ENVIOS = JSON.stringify(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['2020-01-' + String(i).padStart(2, '0'), { nota_sin: 1 }]))); manda(w, '', REP({ id: 9 })); ok(Object.keys(JSON.parse(w.props.EPI_ENVIOS)).length === 45 && JSON.parse(w.props.EPI_ENVIOS)[DIA].reporte_sin === 1, 'guarda 45 días');
  const v = M(); v.props.EPI_ENVIOS = '{malo'; ok(manda(v, '', REP()).ok && filas(v) === 1, 'si la cuenta falla, el reporte entra igual');
});

/* 2. Uno nuevo: sin pagar y con el monto que sale de la tarifa; lo pedido queda aparte */
prueba('nuevo', () => {
  const casos = [['limpieza con su tarifa', {}, 40, null], ['limpieza sin monto', { total: '' }, 40, null], ['limpieza con otro monto', { total: '500' }, 40, { pidio: 500, tarifa: 40 }], ['limpieza en propiedad con tarifa', { propiedad: 'Casa 2', total: '90' }, 90, null], ['limpieza de una pantalla vieja', { propiedad: 'Casa 2', total: '40' }, 90, { pidio: 40, tarifa: 90 }],
    ['supervisión', { categoria: 'Supervisión', total: '99' }, 40, { pidio: 99, tarifa: 40 }], ['ajuste con monto', { categoria: 'Ajuste', total: '75' }, 75, { pidio: 75, tarifa: 0 }], ['ajuste sin monto', { categoria: 'Ajuste', total: '' }, '', null], ['producto', { categoria: 'Nuevo Producto', total: '300.5' }, 300.5, { pidio: 300.5, tarifa: 0 }], ['daños', { categoria: 'Reporte de Daños', total: '80' }, '', null], ['persona fuera de la lista', { reportadoPor: 'otra' + T, total: '60' }, 60, { pidio: 60, tarifa: 0 }], ['correo anterior', { reportadoPor: 'vieja' + T, total: '40' }, 40, null]];
  for (const q of ['ana', '', 'eva', 'ext', 'nadie']) for (const [m, r, total, ped] of casos) { const w = M(), a = manda(w, q, REP(Object.assign({ paid: true, pagadoPor: 'x', qaStatus: 'aprobada', qaComentario: 'c' }, r))), f = fila(w, HOY), g = w.pide('jefa', { action: 'getReport', id: HOY }).data.report;
    if (!(a.ok && a.data.saved && f.total === total && f.paid === false && !f.pagadoPor && !f.qaStatus && !f.qaComentario && a.data.quedo.total === total && igual(g.montoPedido || null, q ? ped : Object.assign({ pidio: 0, tarifa: 0 }, ped, { sinSesion: true })))) ok(false, (q || 'sin sesión') + ', ' + m + ' → ' + JSON.stringify([f.total, f.paid, f.qaStatus, g.montoPedido])); }
  ok(true, casos.length + ' casos por 5 papeles: queda guardado, sin pagar, con su monto y lo pedido aparte; sin sesión, además queda marcado');
  const w = M(); manda(w, 'ana', REP({ categoria: 'Ajuste', total: '75' })); manda(w, 'ana', REP({ id: 2 })); for (const light of [true, false]) { const l = w.pide('segundo', { action: 'getAll', light }).data.reports; ok(l.length === 2 && igual(l[0].montoPedido, { pidio: 75, tarifa: 0 }) && !l[1].montoPedido && !/prueba/.test(JSON.stringify(l[0].montoPedido)), 'la lista ' + (light ? 'resumida' : 'completa') + ' dice lo que falta confirmar, sin decir quién'); }
  for (const [q, m] of [['jefa', {}], ['segundo', {}], ['', robot]]) { const x = M(); manda(x, q, REP({ total: '500', paid: true, qaStatus: 'aprobada' }), m); const f = fila(x, HOY); ok(f.total === 500 && f.paid === true && f.qaStatus === 'aprobada', (q || 'robot') + ': guarda como siempre'); }
  const y = M(); y.hojas.Reportes = []; ok(manda(y, 'ana', REP()).ok && y.hojas.Reportes.length === 2 && y.hojas.Reportes[0][0] === 'id', 'con la hoja vacía pone el encabezado'); ok(manda(M(), 'ana', JSON.stringify(REP())).ok && !manda(M(), 'ana', [1]).ok, 'el reporte también llega como texto');
});

/* 3. Confirmar lo pedido */
prueba('confirmar', () => {
  const listo = () => { const w = M(); manda(w, 'ana', REP({ categoria: 'Ajuste', total: '75' })); return w; }, ped = w => w.pide('jefa', { action: 'getReport', id: HOY }).data.report.montoPedido, A = REP({ categoria: 'Ajuste', total: 75 });
  for (const [m, r, sigue] of [['aprueba la calidad', { qaStatus: 'aprobada' }, true], ['toca «Está bien»', { montoVisto: true }, false], ['lo marca pagado', { paid: true }, true], ['lo marca pagado con otro monto', { paid: true, total: '60' }, true], ['lo marca pagado y sin monto', { paid: true, total: '' }, true], ['lo confirma y lo paga', { paid: true, montoVisto: true, total: '60' }, false], ['cambia el monto', { total: '60' }, false]]) for (const q of ['jefa', 'segundo']) { const w = listo(); manda(w, q, Object.assign({}, A, r)); ok(!!ped(w) === sigue, q + ' ' + m + ': ' + (sigue ? 'sigue por confirmar' : 'queda confirmado')); }
  for (const [q, mas] of [['jefa', {}], ['segundo', {}], ['', robot]]) { const w = listo(), r = manda(w, q, Object.assign({}, A, { paid: true, total: '900' }), mas), f = fila(w, HOY); ok(r.ok && f.paid === true && f.total === 75 && ped(w).pidio === 75 && r.data.quedo.confirmado === false && r.data.quedo.total === 75 && r.data.quedo.montoPedido.pidio === 75, (q || 'robot') + ': al pagar queda el monto que había, y la respuesta dice que falta confirmarlo');
    manda(w, 'jefa', Object.assign({}, A, { paid: true, qaStatus: 'aprobada' })); ok(!!ped(w), 'y sigue por confirmar'); manda(w, 'jefa', Object.assign({}, A, { paid: true, montoVisto: true })); ok(!ped(w) && fila(w, HOY).paid === true, 'hasta que se confirma'); }
  { const w = M([REP({ categoria: 'Ajuste', total: '' })]); manda(w, 'jefa', REP({ categoria: 'Ajuste', total: '30', paid: true })); ok(fila(w, HOY).total === 30 && fila(w, HOY).paid === true, 'sin nada pendiente, pagar guarda como siempre'); }
  for (const q of ['eva', '']) { const w = listo(); manda(w, q, Object.assign({}, A, { montoVisto: true, total: '60', paid: true })); ok(ped(w).pidio === 75 && fila(w, HOY).total === 75 && fila(w, HOY).paid === false, (q || 'sin sesión') + ' no lo confirma'); }
});

prueba('su monto', () => {
  const A = mas => REP(Object.assign({ categoria: 'Ajuste', total: 75 }, mas)), ped = w => w.pide('jefa', { action: 'getReport', id: HOY }).data.report.montoPedido;
  let w = M(); manda(w, 'ana', A()); let r = manda(w, 'ana', A({ total: '60', paid: true, qaStatus: 'aprobada' })); ok(fila(w, HOY).total === 60 && fila(w, HOY).paid === false && ped(w).pidio === 60 && r.data.quedo.total === 60, 'la persona del reporte cambia su monto, y sigue por confirmar');
  w = M(); manda(w, 'ana', REP()); manda(w, 'ana', REP({ total: '500' })); ok(fila(w, HOY).total === 40 && ped(w).pidio === 500, 'en una limpieza el monto es la tarifa y lo pedido queda aparte');
  for (const [m, x, pend] of [['pagado', { paid: true }, true], ['confirmado', { montoVisto: true }]]) { w = M(); manda(w, 'ana', A()); manda(w, 'segundo', A(x)); r = manda(w, 'ana', A({ total: '900' })); ok(fila(w, HOY).total === 75 && !!ped(w) === !!pend && r.data.quedo.total === 75, 'ya ' + m + ', no lo cambia'); }
  w = M(); manda(w, 'ana', A()); manda(w, 'jefa', A({ total: '50' })); manda(w, 'ana', A()); ok(fila(w, HOY).total === 50 && !ped(w), 'un envío atrasado no deshace el monto que puso un administrador');
  w = M([A({ pagadoPor: 'Dueño', qaStatus: 'aprobada', paid: true })]); manda(w, '', A({ total: '1', paid: false, pagadoPor: 'x', reportadoPor: 'eva' + T, qaStatus: 'correccion' })); const f = fila(w, HOY); ok(f.total === 75 && f.paid === true && f.pagadoPor === 'Dueño' && f.reportadoPor === 'ana' + T && f.qaStatus === 'aprobada', 'sin sesión, sobre uno que ya está: pago, monto, persona y revisión quedan');
  w = M(); manda(w, '', A()); ok(ped(w).sinSesion === true, 'uno nuevo sin sesión queda marcado'); manda(w, 'jefa', A({ montoVisto: true })); ok(!ped(w), 'y un administrador lo confirma');
  for (const [q, m] of [['ana', {}], ['', {}], ['jefa', {}], ['segundo', {}], ['', robot]]) for (const ya of [true, false]) { w = M(ya ? [A()] : []); r = manda(w, q, A({ categoria: 'Borrado' }), m); ok(r.ok && r.data.saved === false && r.data.motivo && filas(w) === (ya ? 1 : 0) && (!ya || fila(w, HOY).categoria === 'Ajuste'), 'guardar no borra: ' + (q || (m.robot ? 'robot' : 'sin sesión')) + (ya ? '' : ', uno nuevo')); }
});

/* 3b. Sube la tarifa y reporta */
prueba('sube la tarifa y reporta', () => {
  const conf = (w, q, key, value) => w.pide(q, { action: 'saveConfig', key, value }), CASAS = n => [{ name: 'Casa 1' }, { name: 'Casa 2', tarifaEspecial: n }], sube = w => w.lista().map(v => (v.id === 'v3' ? Object.assign(v, { tarifaLimpieza: 900 }) : v)), ped = (w, id) => w.pide('jefa', { action: 'getReport', id }).data.report.montoPedido;
  for (const q of ['ana', 'eva', 'ext']) { const w = M(); w.pide('jefa', { action: 'getConfig', slim: 1 }); conf(w, q, 'props', CASAS(900)); w.guarda(q, sube(w)); w.pide(q, { action: 'guardarEquipo', value: sube(w) });
    manda(w, 'ana', REP({ total: '900' })); manda(w, 'ana', REP({ id: 2, propiedad: 'Casa 2', total: '900' })); ok(fila(w, HOY).total === 40 && fila(w, 2).total === 90 && ped(w, HOY).pidio === 900 && ped(w, 2).pidio === 900, q + ' no sube la tarifa: el reporte queda con la de siempre y lo pedido, por confirmar'); }
  { const w = M(); manda(w, 'ana', REP()); conf(w, 'jefa', 'props', CASAS(120)); w.guarda('jefa', sube(w)); manda(w, 'ana', REP({ id: 2, total: '900' })); manda(w, 'ana', REP({ id: 3, propiedad: 'Casa 2', total: '120' })); ok(fila(w, HOY).total === 40 && fila(w, 2).total === 900 && fila(w, 3).total === 120 && !ped(w, 2) && !ped(w, 3), 'si la sube un administrador, vale desde el siguiente reporte'); }
});

/* 3c. El número del reporte, y uno igual a otro */
prueba('número', () => {
  const ids = w => w.hojas.Reportes.slice(1).map(f => String(f[0]));
  for (const id of ['a b', '=1+1', '<b>', '../x', 'ñ', 'a_b', 'x'.repeat(41), "1');"]) { const w = M(), a = manda(w, 'ana', REP({ id })), b = manda(w, 'ana', REP({ id, comentarios: 'dos' })); ok(filas(w) === 1 && /^[A-Za-z0-9-]{1,40}$/.test(ids(w)[0]) && a.data.quedo.id === ids(w)[0] && b.data.quedo.id === ids(w)[0] && fila(w, ids(w)[0]).comentarios === 'dos', 'número ' + JSON.stringify(id).slice(0, 14) + ': queda uno limpio, y repetir el envío no lo duplica'); }
  for (const id of [HOY, String(HOY), 'rep-1', 'x'.repeat(40)]) { const w = M(); manda(w, 'ana', REP({ id })); ok(ids(w)[0] === String(id), 'número ' + String(id).slice(0, 14) + ': queda igual'); }
  { const w = M([REP({ id: 'viejo_1' })]); manda(w, 'jefa', REP({ id: 'viejo_1', comentarios: 'c' })); ok(filas(w) === 1 && fila(w, 'viejo_1').comentarios === 'c', 'uno que ya estaba conserva su número'); }
  for (const id of ['', null, {}]) { const w = M(); ok(manda(w, 'ana', REP({ id })).ok && /^\d{13}$/.test(ids(w)[0]), 'sin número: se le pone uno'); }
  const w = M(); ok(!manda(w, 'ana', REP()).data.quedo.igual, 'el primero no avisa'); const r = manda(w, 'ana', REP({ id: 2 })); ok(r.data.quedo.igual === true && filas(w) === 2 && w.pide('jefa', { action: 'getBitacora' }).data.eventos.some(e => /igual a otro/.test(e.detalle)), 'uno igual se guarda, avisa y queda en la bitácora');
  ok(!manda(w, 'ana', REP({ id: 2 })).data.quedo.igual, 'repetir el envío no es otro igual'); for (const [m, x] of [['otra fecha', { fecha: '2026-12-02' }], ['otra propiedad', { propiedad: 'Casa 2' }], ['otra categoría', { categoria: 'Ajuste' }], ['otra persona', { reportadoPor: 'eva' + T }]]) ok(!manda(w, 'ana', REP(Object.assign({ id: 'n' + m.length + m.slice(5, 7).replace(/[^a-z]/g, '') }, x))).data.quedo.igual, m + ': no avisa');
});

/* 4. Uno que ya está: solo se completa */
prueba('completar', () => {
  const U = n => 'https://drive.google.com/uc?id=' + n, base = REP({ total: 40, fotoAntes: [U('a')], danios: [{ desc: 'x', fotos: [null, null] }] });
  for (const q of ['ana', 'eva', 'ext', '', 'nadie']) { const w = M([base]); manda(w, q, REP({ total: '900', paid: true, pagadoPor: 'Dueño', fecha: '2020-01-01', categoria: 'Ajuste', descripcion: 'otra', comentarios: 'nuevo', createdAt: 1, reportadoPor: 'eva' + T, fotoAntes: [U('a'), U('b')], danios: [{ desc: 'x', fotos: [U('c'), U('d')] }], fotosBanos: [{ ducha: U('e') }] }));
    const f = fila(w, HOY); ok(filas(w) === 1 && f.total === 40 && f.paid === false && f.pagadoPor === 'Spacio AM' && f.fecha === '2026-12-01' && f.categoria === 'Limpieza tradicional' && f.reportadoPor === 'ana' + T && f.createdAt === HOY && f.descripcion === 'd' && f.comentarios === 'nuevo' && JSON.parse(f.fotoAntes).length === 2 && JSON.parse(f.danios)[0].fotos.length === 2 && /id=e/.test(f.fotosLimpieza), (q || 'sin sesión') + ': entran las fotos y lo que faltaba; monto, pago y lo escrito no cambian'); }
  /* lo que hace la pantalla: primero sin fotos, luego con ellas; y un envío atrasado o resumido */
  for (const q of ['ana', '', 'jefa']) { const w = M(), fin = REP({ fotoAntes: [U('a')], fotosCloset: [U('b')], inventario: [{ n: 1, foto: U('c') }], _uploading: false }); manda(w, q, REP({ _uploading: true, inventario: [{ n: 1, foto: null }] })); manda(w, q, fin); const antes = JSON.stringify(fila(w, HOY));
    manda(w, q, REP({ _uploading: true, fotosCloset: [null], inventario: [{ n: 1, foto: null }] })); ok(/id=a/.test(antes) && /id=b/.test(antes) && /id=c/.test(antes) && JSON.stringify(fila(w, HOY)) === antes, (q || 'sin sesión') + ': repetir el envío no borra las fotos'); }
  { const w = M([Object.assign({}, base, { fotosLimpieza: { fotosCloset: [U('z')] } })]); manda(w, 'jefa', REP({ total: 40, paid: true, fotoAntes: null, fotoDespues: null, danios: null, _light: true })); const f = fila(w, HOY); ok(f.paid === true && /id=a/.test(f.fotoAntes) && /id=z/.test(f.fotosLimpieza) && /desc/.test(f.danios), 'marcar pagado desde la lista resumida no borra fotos'); }
  { const w = M([base]); manda(w, 'jefa', REP({ total: 40, fotoAntes: [] })); ok(fila(w, HOY).fotoAntes === '[]', 'un administrador sí puede quitar una foto'); }
  { const w = M([REP()]), a = manda(w, 'eva', REP({ categoria: 'Ajuste', propiedad: 'Casa 2', reportadoPor: 'eva' + T, total: '20', descripcion: 'otro' })); manda(w, 'eva', REP({ categoria: 'Ajuste', propiedad: 'Casa 2', reportadoPor: 'eva' + T, total: '20', descripcion: 'otro', fotoAntes: [U('q')] })); ok(filas(w) === 2 && a.data.quedo.id === HOY + 'b' && fila(w, HOY).descripcion === 'd' && /id=q/.test(fila(w, HOY + 'b').fotoAntes), 'dos teléfonos con el mismo número: quedan los dos reportes'); }
  { const w = M([REP()]); w.hojas.Reportes[1][4] = 'Borrado'; const r = manda(w, 'ana', REP()); ok(r.ok && r.data.borrado && filas(w) === 1 && fila(w, HOY).categoria === 'Borrado', 'uno borrado no revive'); }
});

/* 5. Calidad: la pone quien supervisa; la respuesta, la persona del reporte */
prueba('calidad', () => {
  const con = mas => M([REP(Object.assign({ total: 40 }, mas))]), CORR = { qaStatus: 'correccion', qaComentario: 'falta', qaFecha: '2026-12-02' }, resp = { qaStatus: 'corregido', qaRespuesta: 'corregido', qaRespuestaFecha: '2026-12-03' };
  let w = con(); manda(w, 'eva', REP(CORR)); ok(fila(w, HOY).qaStatus === 'correccion' && fila(w, HOY).qaComentario === 'falta' && fila(w, HOY).total === 40, 'supervisor: pide la corrección');
  w = con({ reportadoPor: 'eva' + T }); manda(w, 'eva', REP({ reportadoPor: 'eva' + T, qaStatus: 'aprobada' })); ok(fila(w, HOY).qaStatus === 'pendiente', 'supervisor: su propio reporte no lo aprueba');
  w = con(CORR); manda(w, 'ana', REP(Object.assign({}, CORR, resp, { qaComentario: 'z' }))); ok(fila(w, HOY).qaStatus === 'corregido' && fila(w, HOY).qaRespuesta === 'corregido' && fila(w, HOY).qaComentario === 'falta', 'la persona del reporte responde la corrección');
  w = con(CORR); manda(w, 'ana', REP(Object.assign({}, CORR, { qaStatus: 'aprobada', qaRespuesta: 'aprobada' }))); ok(fila(w, HOY).qaStatus === 'correccion', 'y no se aprueba sola');
  for (const q of ['ext', '', 'nadie']) { w = con(CORR); manda(w, q, REP(Object.assign({}, CORR, resp))); ok(fila(w, HOY).qaStatus === 'correccion', (q || 'sin sesión') + ': no responde por otra persona'); }
  w = con({ qaStatus: 'aprobada', paid: true }); manda(w, 'ana', REP()); ok(fila(w, HOY).qaStatus === 'aprobada' && fila(w, HOY).paid === true, 'un envío atrasado no deshace la aprobación ni el pago');
});

/* 6. Archivos y bitácora */
prueba('archivos', () => {
  const w = M(), sube = (q, m) => w.pide(q, Object.assign({ action: 'uploadFile', b64: 'data:image/jpeg;base64,AA', name: 'fotosCloset-' + HOY + '-0.jpg', mime: 'image/jpeg', subfolder: '' }, m)), ult = () => w.subidos[w.subidos.length - 1];
  for (const q of ['ana', '', 'jefa']) for (const [m, x] of [['foto', {}], ['factura en PDF', { mime: 'application/pdf', name: 'factura-1.pdf' }], ['video del iPhone', { mime: 'video/quicktime' }], ['sin tipo', { mime: '' }], ['HEIC', { mime: 'image/heic' }], ['webm con códec', { mime: 'video/webm;codecs=vp8' }]]) if (!sube(q, x).ok) ok(false, (q || 'sin sesión') + ' sube ' + m);
  ok(w.subidos.length === 18 && w.subidos[0][1] === 'fotosCloset-' + HOY + '-0.jpg', 'fotos, videos y PDF suben como siempre, con el nombre que se usa para recuperarlas');
  for (const [m, x] of [['una página', { mime: 'text/html' }], ['un dibujo con código', { mime: 'image/svg+xml' }], ['un programa', { mime: 'application/zip' }], ['vacío', { b64: '' }], ['demasiado grande', { b64: 'A'.repeat(28e6 + 1) }]]) { const n = w.subidos.length, r = sube('ana', x); ok(!r.ok && r.error.length > 10 && w.subidos.length === n, 'no sube ' + m + ' → ' + r.error); }
  sube('ana', { subfolder: 'limpieza' }); const a = ult()[0]; sube('ana', { subfolder: 'supervisión' }); const b = ult()[0]; sube('ana', { subfolder: 'Otra cosa' }); ok(a === 'Limpieza' && b === 'Supervisión' && ult()[0] === '', 'las carpetas son las de la app'); sube('ana', { name: '../a/b\n.jpg' }); ok(!/[\/\n]/.test(ult()[1]), 'el nombre queda limpio');
  const nota = (q, m) => w.pide(q, Object.assign({ action: 'logEvento', tipo: 'error', detalle: 'x'.repeat(5000), usuario: 'app · administrador' }, m)), ev = () => w.pide('jefa', { action: 'getBitacora' }).data.eventos[0];
  nota('ana'); ok(ev().usuario === 'app · administrador · ana' + T && ev().detalle.length === 500, 'la bitácora dice con qué sesión llegó'); { const n = w.hojas.Bitacora.length; ok(nota('').error === 'session' && w.hojas.Bitacora.length === n, 'sin sesión no se anota'); } nota('', robot); ok(ev().usuario === 'app · administrador', 'la del robot queda igual');
  let r; for (let i = 0; i < 130; i++) r = nota('ana'); ok(r.ok && r.data.tope === true && nota('eva').data.ok === true, 'tope por persona y hora, sin afectar a los demás'); w.cx.EPI_ARCHIVOS_HORA_ = 3; let k = 0; for (let i = 0; i < 30; i++) k += sube('eva', {}).ok ? 1 : 0; ok(k === 3 && /más tarde/.test(sube('eva', {}).error) && sube('segundo', {}).ok, 'archivos: tope amplio por persona y hora');
});

/* 7. Cuando se exija sesión: responde «session» y no guarda; la cola del teléfono lo reenvía al entrar */
prueba('exigir', () => { const w = M([], { props: { SESION_EXIGIR: '1' } }); for (const [a, x] of [['saveReport', { data: REP() }], ['uploadFile', { b64: 'AA' }], ['logEvento', {}]]) ok(w.pide('', Object.assign({ action: a }, x)).error === 'session', a + ' pide entrar'); ok(!filas(w) && manda(w, 'ana', REP()).ok && filas(w) === 1, 'y con sesión entra'); });
console.log(bien + ' bien'); process.exit(fallo);
