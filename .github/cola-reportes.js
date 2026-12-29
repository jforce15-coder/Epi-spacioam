/* Ningún trabajo se pierde en el teléfono y nadie se queda sin entrar (app.jsx), con dobles y sin red. Corre las piezas de
   la página tal cual: la cola de reportes, saveReportFull y la entrada (loginUser).
   Uso: node .github/cola-reportes.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const t = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'app.jsx'), 'utf8');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const prueba = async (m, f) => { try { await f(); } catch (e) { fallo = 1; console.log('::error::' + m + ': ' + e.message); } };
const trozo = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); if (i < 0 || j < 0) throw new Error('no encuentro «' + a + '» en app.jsx'); return t.slice(i, j); };
const F = x => 'data:image/jpeg;base64,' + x.repeat(60), copia = x => JSON.parse(JSON.stringify(x));

function telefono(o = {}) {
  const w = { mem: o.mem || {}, base: o.base || {}, hoja: {}, borrados: [], avisos: [], sesion: true, red: true, cabe: 5e6, cabeBase: true, pidio: [] };
  const ls = { getItem: k => (k in w.mem ? w.mem[k] : null), setItem: (k, v) => { if (String(v).length > w.cabe) throw new Error('QuotaExceededError'); w.mem[k] = String(v); }, removeItem: k => { delete w.mem[k]; } };
  const almacen = { put: (v, k) => { if (!w.cabeBase) throw new Error('no cupo'); w.base[k] = copia(v); return {}; }, get: k => ({ result: w.base[k] && copia(w.base[k]) }), delete: k => { delete w.base[k]; return {}; } };
  const indexedDB = { open: () => { const a = { result: { createObjectStore() {}, close() {}, transaction: () => { const x = { objectStore: () => almacen }; setTimeout(() => x.oncomplete && x.oncomplete(), 0); return x; } } }; setTimeout(() => a.onsuccess(), 0); return a; } };
  const cx = w.cx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, JSON, Object, Math, Date, String, Array, Promise, Number, Error, setTimeout: f => setTimeout(f, 0), IS_CLAUDE_SANDBOX: false, localStorage: ls, indexedDB, alert: x => w.avisos.push(x),
    epiSinSesion: () => !w.sesion, SubidaAdelantada: { aplicar: x => x }, camposDeFoto: () => ['fotosTv'],
    processMedia: async r => { const s = JSON.stringify(r), x = JSON.parse(w.fotos === false ? s : s.replace(/data:image[^"]*/g, 'https://drive/x')); x._upFail = w.fotos === false && /data:/.test(s) ? 1 : 0; return x; },
    apiCall: async (a, p) => { w.pidio.push(a); if (w.alPedir) await w.alPedir(a, p); if (!w.red) throw new Error('sin señal'); if (w.dice) return w.dice(p); w.hoja[p.data.id] = copia(p.data); return { saved: true }; } });
  vm.runInContext(trozo(t.includes('\nvar SEG_LLAVES') ? 'var SEG_LLAVES' : t.includes('\nfunction stripBase64(') ? 'function stripBase64(' : 'async function saveReportFull(', 'async function deleteReportById'), cx);   // con el seguimiento por llave, que va justo antes
  vm.runInContext(trozo('var RETRY_KEY', '/* ─── Error Boundary'), cx);
  w.cola = () => JSON.parse(w.mem.sam_retry_q || '[]'); w.va = (f, forzar) => cx.rq_process(f, forzar); return w;
}
const REP = (id, mas) => Object.assign({ id, categoria: 'Ajuste', propiedad: 'Casa 1', total: '10', fotoAntes: [], fotoDespues: [], factura: null }, mas);

(async () => {
  await prueba('sin sesión', async () => {
    const w = telefono(); w.sesion = false; let e = ''; try { await w.cx.saveReportFull(REP(1)); } catch (x) { e = x.message; }
    ok(e === 'session' && !w.pidio.length, 'sin sesión no se manda nada'); ok(await w.cx.rq_add(REP(1, { fotoAntes: [F('a')] })) === true, 'queda en el teléfono');
    for (let i = 0; i < 6; i++) await w.va(null, true); ok(w.cola().length === 1 && w.cola()[0].attempts === 0 && !w.pidio.length, 'mientras no entre, espera sin gastar intentos');
    w.sesion = true; const f = []; await w.va(r => f.push(r.id), true); ok(!w.cola().length && w.hoja[1].fotoAntes[0] === 'https://drive/x' && f.join() === '1', 'al entrar se envía solo, con sus fotos');
  });
  await prueba('el servidor pide sesión', async () => { const w = telefono(); await w.cx.rq_add(REP(1)); await w.cx.rq_add(REP(2)); w.dice = () => { throw new Error('session'); }; await w.va(null, true); ok(w.cola().length === 2 && w.cola().every(x => !x.attempts) && w.pidio.length === 1, 'si el servidor pide entrar, la cola se queda quieta'); });
  await prueba('cola vieja', async () => {
    const vieja = [{ rep: REP(1, { fotoAntes: [F('a')] }), attempts: 3, nextTry: Date.now() - 1 }, { rep: REP(2), attempts: 1, nextTry: Date.now() - 1 }, null, { rep: null }], w = telefono({ mem: { sam_retry_q: JSON.stringify(vieja) } });
    ok(w.cx.rq_pending().length === 2, 'la cola que dejó la página anterior se ve completa'); await w.va(null, false); ok(!w.cola().length && w.hoja[1] && w.hoja[2], 'y se envía, también lo que ya llevaba tres intentos');
    const m = telefono({ mem: { sam_retry_q: '{malo' } }); ok(m.cx.rq_get().length === 0 && await m.cx.rq_add(REP(1)), 'una cola que no se puede leer no detiene la página');
  });
  await prueba('sin señal', async () => { const w = telefono(); w.red = false; await w.cx.rq_add(REP(1)); for (let i = 0; i < 8; i++) await w.va(null, true); const x = w.cola()[0]; ok(x.attempts === 8 && x.nextTry - Date.now() > 5e5 && x.nextTry - Date.now() < 7e5, 'sin señal sigue intentando cada 10 minutos, sin rendirse'); const n = w.pidio.length; await w.va(null, false); ok(w.pidio.length === n, 'y respeta el turno'); w.red = true; await w.va(null, true); ok(w.hoja[1] && !w.cola().length, 'al volver la señal, llega'); });
  await prueba('mientras se envía', async () => {
    const w = telefono(); await w.cx.rq_add(REP(1)); let una = true; w.alPedir = async () => { if (una) { una = false; await w.cx.rq_add(REP(2)); await w.cx.rq_add(REP(1, { total: '99' })); } };
    await w.va(null, true); ok(w.cola().map(x => x.rep.id).sort().join() === '1,2' && w.cola().find(x => x.rep.id === 1).rep.total === '99', 'lo que entra a la cola mientras se envía otro no se pierde'); await w.va(null, true); ok(w.hoja[1].total === '99' && w.hoja[2] && !w.cola().length, 'y sale en la siguiente vuelta');
    const v = telefono(); await v.cx.rq_add(REP(1, { fotoAntes: [F('a')] })); v.fotos = false; await v.va(null, true); ok(v.cola().length === 1 && /^data:/.test(v.cola()[0].rep.fotoAntes[0]), 'si las fotos no subieron, siguen en la cola'); v.fotos = true; await v.va(null, true); ok(!v.cola().length && /^https/.test(v.hoja[1].fotoAntes[0]), 'hasta que suben');
    const d = telefono(); await d.cx.rq_add(REP(1)); await Promise.all([d.va(null, true), d.va(null, true)]); ok(d.pidio.length === 2, 'dos vueltas a la vez no lo mandan dos veces');
  });
  await prueba('no cabe', async () => {
    const w = telefono(); w.cabe = 400; ok(await w.cx.rq_add(REP(1, { fotoAntes: [F('a'.repeat(20))] }), [7]) === true && w.cola()[0].db === true && /^data:/.test(w.base[1].fotoAntes[0]), 'lo que no cabe va a la base del teléfono, con sus fotos');
    let quita; await w.va((r, x) => { quita = x; }, true); await new Promise(r => setTimeout(r, 5)); ok(!w.cola().length && !w.base[1] && /^https/.test(w.hoja[1].fotoAntes[0]) && quita.join() === '7', 'se envía completo, y el que reemplaza se borra después'); 
    const p = telefono(); p.cabe = 400; await p.cx.rq_add(REP(1, { descripcion: 'd', fotoAntes: [F('a'.repeat(20))] })); Object.keys(p.base).forEach(k => delete p.base[k]); await p.va(null, true); ok(p.hoja[1] && p.hoja[1].descripcion === 'd', 'si el teléfono borró las fotos, el trabajo llega igual');
    const n = telefono(); n.cabe = 400; n.cabeBase = false; ok(await n.cx.rq_add(REP(1, { fotoAntes: [F('a'.repeat(20))] })) === false && !n.cola().length, 'si no cabe en ningún lado, lo dice');
  });
  await prueba('no queda', async () => { const w = telefono(); await w.cx.rq_add(REP(1)); await w.cx.rq_add(REP(2)); w.dice = p => (p.data.id === 1 ? { saved: false, motivo: 'Ese reporte ya se había borrado.' } : { saved: true, quedo: { id: 2, total: 40, paid: false, montoPedido: { pidio: 500, tarifa: 40 } } }); let r; await w.va(x => { r = x; }, true); ok(!w.cola().length && w.avisos.length === 1 && /ya se había borrado/.test(w.avisos[0]), 'si el servidor dice que no quedó, la página avisa'); ok(r.total === 40 && r.paid === false && r.montoPedido.pidio === 500, 'la pantalla muestra el monto que quedó en la hoja'); ok(w.cx.rep_quedo({ id: 1, montoPedido: {}, montoVisto: true }, { quedo: { id: 1, total: 5, paid: true, confirmado: true } }).montoPedido === null, 'y al confirmarlo se quita el aviso'); });

  /* La entrada */
  const entrada = async (escribe, clave, o) => {
    const v = { correo: null, epi: null, err: '', dentro: null, login: [], preg: 0 }, mem = o.yaEntro ? { epi_cuenta: '1' } : {};
    const cx = vm.createContext({ Promise, String, Object, setTimeout: (f, ms) => setTimeout(f, ms > 5000 ? 30 : 0), localStorage: { getItem: k => mem[k] || null, setItem: (k, x) => { mem[k] = x; } }, L: a => a, busy: false, email: escribe, pass: clave, rEmail: 0, rPass: 0, sacudir() {},
      setErr: x => { v.err = x; }, setBusy: x => { v.ocupado = x; }, setDesdeLocal: x => { v.epi = x; }, setNp1() {}, setNp2() {}, setInitEmail: x => { v.correo = x; }, finalizeSA: (p, m) => { v.dentro = m; },
      global_SAAuth: () => ({ login: async (e, c) => { v.login.push(e); return o.login(e, c); } }), epiServidor: () => { v.preg++; return o.lento ? new Promise(() => {}) : Promise.resolve(o.epi || null); } });
    vm.runInContext((t.includes('function epi_yaEntro(') ? trozo('function epi_yaEntro(', 'function Login({') : '') + trozo('  function loginUser() {', '  /* Guarda la contraseña inicial'), cx); cx.loginUser(); await new Promise(r => setTimeout(r, 90)); v.mem = mem; return v;
  };
  const FICHA = { ok: true, vendor: { email: 'ana@prueba.test' } }, no = e => () => ({ ok: false, error: e }), abre = c => (e, x) => (e === 'ana@prueba.test' && x === c ? { ok: true, profile: { email: e } } : { ok: false, error: e.includes('@') ? 'bad_pass' : 'no_user' });
  await prueba('entrar', async () => {
    let v = await entrada('ana', 'vieja', { epi: Object.assign({ otra: true }, FICHA), login: abre('nueva') }); ok(v.correo === 'ana@prueba.test' && v.epi === true && !v.login.length && !v.ocupado, 'usuario sin arroba y contraseña anterior: crea la suya con su correo, sin gastar intentos de su cuenta');
    v = await entrada('ana', 'igual', { epi: Object.assign({ otra: false }, FICHA), login: abre('igual') }); ok(v.dentro === 'ana@prueba.test' && v.login.join() === 'ana@prueba.test', 'usuario sin arroba y su cuenta abre con la misma: entra');
    v = await entrada('ana', 'igual', { yaEntro: true, epi: Object.assign({ otra: false }, FICHA), login: abre('igual') }); ok(v.dentro === 'ana@prueba.test', 'igual en un teléfono donde ya había entrado');
    v = await entrada('ana@prueba.test', 'nueva', { login: abre('nueva') }); ok(v.dentro && v.mem.epi_cuenta === '1', 'con su cuenta entra, y el teléfono lo recuerda'); v = await entrada('ana@prueba.test', 'nueva', { yaEntro: true, login: abre('nueva') }); ok(v.dentro && v.preg === 0, 'y la próxima vez va directo');
    v = await entrada('ana@prueba.test', 'nueva', { lento: true, login: abre('nueva') }); ok(v.dentro, 'si el servidor de Epi tarda, entra igual');
    v = await entrada('ana@prueba.test', 'vieja', { epi: FICHA, login: no('bad_pass') }); ok(v.correo === 'ana@prueba.test' && v.epi === true, 'con el servidor anterior también crea la suya'); v = await entrada('ana@prueba.test', 'COD', { login: no('needs_password') }); ok(v.correo === 'ana@prueba.test' && v.epi === false, 'con el código temporal, crea la suya');
    v = await entrada('ana@prueba.test', 'mala', { login: abre('nueva') }); ok(!v.dentro && !v.correo && /incorrectos/.test(v.err) && v.preg === 1 && v.login.length === 1, 'contraseña mala: lo dice, con una sola pregunta a cada lado'); v = await entrada('ana@prueba.test', 'x', { epi: Object.assign({ otra: false }, FICHA), login: no('no_user') }); ok(/no tiene cuenta/.test(v.err) && !v.ocupado, 'sin cuenta: dice qué hacer');
  });
  ok(!/var DEF_V\b/.test(t) && /useState\(\[\]\);\n {2}const \[props,/.test(t), 'sin conexión no se muestran personas inventadas');
  console.log(bien + ' bien'); process.exit(fallo);
})();
