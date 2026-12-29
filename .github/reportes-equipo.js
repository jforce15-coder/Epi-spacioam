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
  for (const q of ['ana', 'eva', 'segundo']) ok(!cuenta(q).ok, q + ' no la pide'); ok(!cuenta('').ok, 'sin sesión tampoco');
  w.props.EPI_ENVIOS = JSON.stringify(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['2020-01-' + String(i).padStart(2, '0'), { nota_sin: 1 }]))); manda(w, '', REP({ id: 9 })); ok(Object.keys(JSON.parse(w.props.EPI_ENVIOS)).length === 45 && JSON.parse(w.props.EPI_ENVIOS)[DIA].reporte_sin === 1, 'guarda 45 días');
  const v = M(); v.props.EPI_ENVIOS = '{malo'; ok(manda(v, '', REP()).ok && filas(v) === 1, 'si la cuenta falla, el reporte entra igual');
});
console.log(bien + ' bien'); process.exit(fallo);
