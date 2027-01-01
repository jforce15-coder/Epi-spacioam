/* La lista del equipo se guarda según el papel de la sesión (apps-script/permisos.js). Con dobles y sin red: carga TODO el
   Apps Script, entra por route() como cualquier pantalla y revisa cada papel, lo permitido y lo negado. Las pantallas
   guardan con su propia función (saveConfigItem de app.jsx), también la de una versión anterior si se le pasa.
   node .github/permisos-equipo.js [carpeta] [app.jsx de otra versión] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const RAIZ = path.resolve(process.argv[2] || '.'), DIR = path.join(RAIZ, 'apps-script');
const PAGINAS = [['esta página', path.join(RAIZ, 'app.jsx')]].concat(process.argv[3] ? [['la página anterior', path.resolve(process.argv[3])]] : []);
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
process.exitCode = 1;   // si algo se queda colgado antes del final, la revisión falla
const con = b => Array.from(Buffer.from(b)).map(x => (x > 127 ? x - 256 : x)), buf = b => typeof b === 'string' ? Buffer.from(b) : Buffer.from(Array.from(b).map(x => x & 255));
const ROBOT = 'robot-de-prueba', copia = x => JSON.parse(JSON.stringify(x));

const EQUIPO = () => [
  { id: 'v1', name: 'Jefa', email: 'jefa@prueba.test', active: true, isAdmin: true, tipo: 'interno', categoria: 'Administrativo' },
  { id: 'v2', name: 'Segundo', email: 'segundo@prueba.test', active: true, isAdmin: true, tipo: 'interno', phone: '2' },
  { id: 'v3', name: 'Ana', email: 'ana@prueba.test', active: true, isAdmin: false, tipo: 'interno', categoria: 'EPI Limpieza', phone: '3', tarifaLimpieza: 10, prevEmails: ['vieja@prueba.test'] },
  { id: 'v4', name: 'Eva', email: 'eva@prueba.test', active: true, isAdmin: false, isSupervisor: true, tipo: 'interno', notifSetupDone: true, phone: '4' },
  { id: 'v5', name: 'Externo', email: 'ext@prueba.test', active: true, tipo: 'externo', phone: '5' },
  { id: 'v6', name: 'Baja', email: 'baja@prueba.test', active: false, tipo: 'interno', phone: '6' },
  { id: 'v7', name: 'Marcado', email: 'marcado@prueba.test', active: true, isAdmin: true, adminPrincipal: true, tipo: 'interno' }
];
const ROL = { jefa: 'admin_principal', segundo: 'admin_secundario', ana: 'tecnico_limpieza', eva: 'supervisor', ext: 'proveedor_externo', baja: 'tecnico_limpieza', marcado: 'admin_secundario', nadie: 'tecnico_limpieza', otraapp: 'tecnico_limpieza' };

function mundo(o = {}) {
  const w = { cfg: o.cfg || [['vendors', JSON.stringify(EQUIPO())], ['vendors_n', '1'], ['company', '{}']], props: {}, cache: {}, login: {}, mudo: false, sinLogin: false, pidio: [] };
  Object.keys(ROL).forEach((k, i) => { w.login[k + '@prueba.test'] = { user_id: 'U' + i, email: k + '@prueba.test', apps: { epi: ROL[k] } }; });
  w.login['otraapp@prueba.test'].apps.mi = 'admin_principal';
  /* La hoja de mentira lee como la de verdad: lo que empieza con = se calcula, el apóstrofo de adelante se quita, un número
     escrito como texto queda como número y un texto que empieza con + o - y no es número da error. */
  const celda = v => { if (typeof v !== 'string') return v == null ? '' : v; if (v.length > 50000) throw new Error('celda llena'); if (v[0] === "'") return v.slice(1); if (/^[+-]?\d+(\.\d+)?$/.test(v)) return Number(v); const t = /^="([^"]*)"$/.exec(v); return t ? t[1] : /^[=+\-@]/.test(v) ? '#ERROR!' : v; };
  w.hojas = {};
  const hoja = nombre => { const F = () => (nombre === 'Config' ? w.cfg : (w.hojas[nombre] = w.hojas[nombre] || [])), nada = o => new Proxy(o, { get: (t, k) => (k in t ? t[k] : () => nada(t)) });
    return nada({ getDataRange: () => ({ getValues: () => (F().length ? F().map(f => f.slice()) : [['']]) }), getLastRow: () => F().length, getLastColumn: () => Math.max(1, ...F().map(f => f.length)), getMaxColumns: () => w.anchas || 27, insertColumnsAfter: (c, n) => { w.anchas = c + n; },
      getRange: (f, c, nf = 1, nc = 1) => { const pon = m => m.forEach((x, a) => x.forEach((v, b) => { while (F().length < f + a) F().push([]); F()[f - 1 + a][c - 1 + b] = celda(v); })); const mapa = g => Array.from({ length: nf }, (_, a) => Array.from({ length: nc }, (_, b) => g(a, b)));
        if (c + nc - 1 > 27 && nombre === 'Reportes' && c + nc - 1 > (w.anchas || 27)) throw new Error('fuera de la hoja');
        return nada({ setValue: v => pon([[v]]), getValue: () => mapa((a, b) => (F()[f - 1 + a] || [])[c - 1 + b])[0][0], setValues: pon, clearContent: () => pon(mapa(() => '')), getValues: () => mapa((a, b) => { const x = (F()[f - 1 + a] || [])[c - 1 + b]; return x == null ? '' : x; }) }); },
      appendRow: f => { F().push(f.map(celda)); } }); };
  let candado = false;
  const lock = { tryLock: () => (candado = true), waitLock: () => { candado = true; }, releaseLock: () => { candado = false; }, hasLock: () => candado };
  const almacen = m => ({ getProperty: k => (k in m ? m[k] : null), setProperty: (k, v) => { m[k] = String(v); }, deleteProperty: k => { delete m[k]; }, getProperties: () => m });
  const resp = t => ({ getContentText: () => t, getResponseCode: () => 200 });
  const cx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, Logger: { log() {} },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(), sleep() {}, formatDate: (d, z) => new Date(new Date(d).getTime() - (/GMT-6/.test(z || '') ? 216e5 : 0)).toISOString().slice(0, 10), base64EncodeWebSafe: b => buf(b).toString('base64url'),
      computeDigest: (a, d) => con(crypto.createHash('sha256').update(buf(d)).digest()), computeHmacSha256Signature: (d, k) => con(crypto.createHmac('sha256', buf(k)).update(buf(d)).digest()), newBlob: b => ({ getBytes: () => con(buf(b)), getDataAsString: () => buf(b).toString() }) },
    PropertiesService: { getScriptProperties: () => almacen(w.props) }, LockService: { getScriptLock: () => lock, getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in w.cache ? w.cache[k] : null), getAll: ks => Object.fromEntries(ks.filter(k => k in w.cache).map(k => [k, w.cache[k]])), put: (k, v) => { w.cache[k] = String(v); }, putAll: m => Object.assign(w.cache, m), remove: k => { delete w.cache[k]; } }) },
    ContentService: { MimeType: { JSON: 1, TEXT: 2 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    SpreadsheetApp: { flush() { w.flush = candado; }, openById: () => ({ getSheetByName: n => (n === 'Config' || w.hojas[n] ? hoja(n) : null), insertSheet: n => { w.hojas[n] = []; return hoja(n); } }) }, DriveApp: {}, MailApp: {}, GmailApp: {}, ScriptApp: { getProjectTriggers: () => [] }, Session: { getScriptTimeZone: () => 'GMT-6' },
    UrlFetchApp: { fetch: (u, p) => {
      if (JSON.parse(p.payload).action === 'getDoc') { const d = JSON.parse(p.payload); w.pidio.push('getDoc' + (candado ? '!' : '')); if (!w.docs) throw new Error('sin red'); w.aDocs = d; return resp(JSON.stringify(d.token === 'llave-de-prueba' || (!w.docsVieja && d.session) ? { ok: true, doc: w.docs[d.id] || null } : { ok: false, error: 'token' })); }
      const b = JSON.parse(p.payload), s = String(b.session || '').replace('firmada.', ''), yo = Object.values(w.login).find(x => x.user_id === s); w.pidio.push(b.action + (candado ? '!' : '')); if ('token' in b) w.conLlave = true;
      if (w.sinLogin) throw new Error('sin red');
      if (w.loginDice) return resp(JSON.stringify({ ok: false, error: w.loginDice }));
      if (b.action === 'verify') return resp(JSON.stringify(yo ? { ok: true, profile: yo } : { ok: false, error: 'session' }));
      if (w.mudo) throw new Error('sin red');
      const de = w.login[String(b.email).toLowerCase()]; return resp(JSON.stringify(!de ? { ok: false, error: 'no_user' } : de.user_id === s ? { ok: true, profile: de } : { ok: false, error: 'forbidden' }));
    } }
  });
  fs.readdirSync(DIR).filter(f => f.endsWith('.js')).forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), cx, { filename: f }));
  cx.SES_ROBOT_HASH_ = crypto.createHash('sha256').update(ROBOT).digest('hex');
  Object.assign(w.props, { ADELANTOS_RESTAURADOS_20261101: '1', EPI_PAGOS_RESTAURADOS_20261126: '1' }, o.props);
  w.ses = quien => (quien ? 'firmada.' + w.login[quien + '@prueba.test'].user_id : undefined);
  w.pide = (quien, cuerpo) => JSON.parse(cx.route({ postData: { contents: JSON.stringify(Object.assign({ session: w.ses(quien) }, cuerpo)) } }).t);
  w.lista = () => { const m = Object.fromEntries(w.cfg), n = parseInt(m.vendors_n, 10) || 1; let l = []; for (let i = 1; i <= n; i++) l = l.concat(JSON.parse(m[i === 1 ? 'vendors' : 'vendors_' + i] || '[]')); return l; };
  w.ficha = id => w.lista().find(v => v.id === id);
  w.guarda = (quien, lista, mas) => w.pide(quien, Object.assign({ action: 'saveConfig', key: 'vendors', value: lista }, mas));
  w.clave = (id, c) => cx.epiClaveVendorOk_({ id }, c);
  w.cx = cx; return w;
}
if (require.main !== module) { module.exports = { mundo, EQUIPO, ROL, ROBOT, RAIZ, PAGINAS }; return; }   // lecturas-equipo.js usa el mismo mundo de mentira
const cambia = (l, id, x) => l.map(v => (v.id === id ? Object.assign({}, v, x) : v));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FOTO = 'data:image/jpeg;base64,' + 'A'.repeat(200);

/* 1. Quien no es administrador principal: lo suyo sí, lo demás no */
for (const [q, id] of [['ana', 'v3'], ['eva', 'v4'], ['ext', 'v5'], ['segundo', 'v2']]) {
  let w = mundo(), r = w.guarda(q, cambia(w.lista(), id, { phone: '99', foto: FOTO }));
  ok(r.ok && w.ficha(id).phone === '99' && w.ficha(id).foto === FOTO && igual(w.lista().filter(v => v.id !== id), EQUIPO().filter(v => v.id !== id)), q + ': guarda su teléfono y su foto, y la lista queda igual en lo demás');
  w = mundo(); const mala = cambia(w.lista(), id, { isAdmin: true, adminPrincipal: true, isSupervisor: true, active: false, tarifaLimpieza: 999, salarioBase: 9, name: 'X', id2: 1, planilla: true, galeriaFotos: '2030-01-01', password: 'nueva123' });
  r = w.guarda(q, mala); ok(igual(w.lista(), EQUIPO()) && !w.clave(id, 'nueva123'), q + ': su rol, su tarifa, sus permisos y su contraseña no cambian por la lista');
  w = mundo(); w.guarda(q, cambia(w.lista(), 'v1', { phone: '0', isAdmin: false, email: 'x@prueba.test', password: 'nueva123' })); ok(igual(w.lista(), EQUIPO()) && !w.clave('v1', 'nueva123'), q + ': la ficha de otra persona no cambia');
  w = mundo(); w.guarda(q, w.lista().filter(v => v.id === id)); w.guarda(q, w.lista().concat({ id: 'v9', email: 'v9@prueba.test', active: true, isAdmin: true })); w.guarda(q, []); ok(igual(w.lista(), EQUIPO()), q + ': no da de baja ni de alta a nadie');
  w = mundo(); w.guarda(q, [], { key: 'vendors_n', value: 9 }); w.guarda(q, [{ id: 'v9' }], { key: 'vendors_2' }); ok(igual(w.lista(), EQUIPO()) && String(Object.fromEntries(w.cfg).vendors_n) === '1' && !w.cfg.some(f => f[0] === 'vendors_2'), q + ': no cambia el tamaño ni agrega partes');
}
{ let w = mundo(), r = w.guarda('ana', JSON.stringify(cambia(w.lista(), 'v3', { phone: '77' }))); ok(r.ok && w.ficha('v3').phone === '77', 'la lista en texto también se entiende');
  for (const key of [['vendors'], 'Vendors', ' vendors', 'vendors_x', 'vendors ', { a: 1 }]) { w = mundo(); w.guarda('ana', [{ id: 'v9' }], { key }); ok(igual(w.lista(), EQUIPO()) && !w.cfg.some(f => /vendors/i.test(String(f[0])) && !['vendors', 'vendors_n'].includes(f[0])), 'una clave parecida no toca la lista: ' + JSON.stringify(key)); }
  w = mundo(); const vieja = w.lista(); w.guarda('jefa', cambia(w.lista(), 'v5', { phone: '55', tarifaLimpieza: 7 })); w.guarda('ana', cambia(vieja, 'v3', { phone: '33' })); ok(w.ficha('v5').tarifaLimpieza === 7 && w.ficha('v5').phone === '55' && w.ficha('v3').phone === '33', 'una pantalla abierta desde antes no deshace lo que guardó el administrador');
  w = mundo(); r = w.guarda('ana', cambia(w.lista(), 'v3', { foto: 'javascript:alert(1)' })); ok(!r.ok && !w.ficha('v3').foto, 'una foto que no es una imagen no se guarda, y lo dice'); }

/* 2. Administradores, robot y quien no puede entrar */
{ let w = mundo(), r = w.guarda('segundo', cambia(cambia(w.lista(), 'v3', { avisoDias: 3, tarifaLimpieza: 1 }), 'v5', { avisoDias: 50 })); ok(r.ok && igual(w.lista(), cambia(EQUIPO(), 'v3', { avisoDias: 3 })), 'administrador secundario: cambia la anticipación del aviso de cualquiera, y nada más');
  w = mundo(); w.guarda('eva', cambia(w.lista(), 'v3', { avisoDias: 3 })); ok(igual(w.lista(), EQUIPO()), 'supervisor: la anticipación del aviso no');
  for (const q of ['jefa', 'marcado']) { w = mundo(); const l = cambia(w.lista().filter(v => v.id !== 'v5'), 'v3', { isSupervisor: true, email: 'otro@prueba.test', password: 'nueva123' }).concat({ id: 'v9', email: 'v9@prueba.test', active: true, password: 'inicial9' });
    r = w.guarda(q, l); ok(r.ok && w.lista().length === 7 && !w.ficha('v5') && w.ficha('v3').isSupervisor && w.ficha('v3').email === 'otro@prueba.test' && w.clave('v3', 'nueva123') && w.clave('v9', 'inicial9') && !JSON.stringify(w.cfg).includes('password'), q + ': administrador principal, altas, bajas, papeles y contraseñas como siempre'); }
  w = mundo(); r = w.pide('', { action: 'saveConfig', key: 'vendors', value: cambia(w.lista(), 'v3', { phone: '1' }), robot: ROBOT }); ok(r.ok && w.ficha('v3').phone === '1', 'el robot del Hub guarda como siempre');
  for (const key of ['vendors', 'vendors_2', 'vendors_n']) { w = mundo(); r = w.guarda('', [], { key, session: 'inventada.firma' }); const r2 = w.guarda('', [], { key }); ok(r.error === 'session' && r2.error === 'session' && igual(w.lista(), EQUIPO()), 'sin sesión válida, ' + key + ' responde «session» (la pantalla vuelve al login)'); }
  for (const [q, m] of [['nadie', 'quien no está en la lista'], ['otraapp', 'quien solo es principal en otra app']]) { w = mundo(); r = w.guarda(q, cambia(w.lista(), 'v6', { phone: '0', active: true })); ok(!r.ok && /no está en la lista/.test(r.error) && igual(w.lista(), EQUIPO()), m + ': no guarda, y se lo dice'); }
  w = mundo(); r = w.pide('jefa', { action: 'saveConfig', key: 'adminpin', value: '1234' }); ok(!r.ok && !('EPI_ADMIN_PIN' in w.props), 'el PIN sigue sin guardarse por aquí');
  for (const key of ['ausencias', 'swaps', 'feedback', 'regSol', 'adelantos', 'codigos', 'hubTareas']) { w = mundo(); r = w.guarda(/^(regSol|adelantos)$/.test(key) ? 'ana' : 'segundo', [key === 'adelantos' ? { id: 1, vendorEmail: 'ana@prueba.test', monto: 10, cuotas: 1, cobroSemanal: 10 } : { id: 1, email: 'x@prueba.test' }], { key }); ok(r.ok && w.cfg.some(f => f[0] === key), 'el trabajo diario sigue igual: ' + key); } }

/* 2b. De baja: ni lee ni guarda, tenga el papel que tenga; un trabajo pendiente sí llega */
{ const TODO = ['getConfig', 'getAll', 'getReport', 'getHeavy', 'deleteReport', 'saveConfig', 'guardarEquipo', 'guardarPagos', 'getBitacora', 'logEvento', 'syncReservas'];
  for (const [q, apps, cambio] of [['baja', { epi: 'tecnico_limpieza' }], ['baja', { epi: 'admin_principal' }], ['baja', { epi: 'admin_secundario', mi: 'admin_principal' }], ['baja', { mi: 'admin_principal' }], ['nadie', { epi: 'supervisor' }, l => { l[5].email = 'otro@prueba.test'; l[5].prevEmails = ['nadie@prueba.test']; }]]) {
    const w = mundo(); w.login[q + '@prueba.test'].apps = apps; if (cambio) { const l = w.lista(); cambio(l); w.cfg.find(f => f[0] === 'vendors')[1] = JSON.stringify(l); } const antes = copia(w.cfg), n = 'de baja, ' + JSON.stringify(apps);
    ok(['hubTareas', 'schedules', 'props', 'vendors', 'adelantos'].every(key => w.pide(q, { action: 'saveConfig', key, value: [{ id: 1 }] }).error === 'sin_permiso') && TODO.every(a => w.pide(q, { action: a, key: 'props', value: [], id: '1' }).error === 'sin_permiso') && igual(w.cfg, antes), n + ': no lee ni guarda');
    ok(w.pide(q, { action: 'saveReport', data: { id: 5, categoria: 'Ajuste', total: 5 } }).data.saved && w.cx.epiYo_({ email: q + '@prueba.test', apps }, w.lista()).principal === false, n + ': un trabajo pendiente sí llega'); }
  const w = mundo(), l = w.lista(); l.push(Object.assign({}, l[5], { id: 'v8', active: true })); w.cfg.find(f => f[0] === 'vendors')[1] = JSON.stringify(l); ok(w.pide('baja', { action: 'getConfig', slim: 1 }).ok, 'con otra ficha activa, sigue entrando'); }

/* 3. El correo propio: solo si el login ya lo tiene */
{ const N = 'nueva@prueba.test', mueve = (w, q, a) => { const p = w.login[q + '@prueba.test']; delete w.login[q + '@prueba.test']; w.login[a] = Object.assign({}, p, { email: a }); return 'firmada.' + p.user_id; };
  let w = mundo(), l = cambia(w.lista(), 'v3', { email: N, phone: '8' }), r = w.guarda('ana', l); ok(!r.ok && /administrador/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test' && w.ficha('v3').phone === '8', 'sin que el login lo tenga, el correo no cambia y lo dice; el teléfono sí');
  w = mundo(); w.mudo = true; r = w.guarda('ana', l); ok(!r.ok && /no contestó/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test', 'si el login no contesta, el correo tampoco cambia');
  w = mundo(); r = w.guarda('ana', cambia(w.lista(), 'v3', { email: 'eva@prueba.test' })); ok(!r.ok && /en uso/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test', 'el correo de otra persona no se puede tomar');
  ok(['verify', 'profile'].every(x => w.pidio.some(y => y.replace('!', '') === x)) && !w.conLlave, 'al login se le pregunta solo con la sesión, sin llave');
  w = mundo(); r = w.guarda('ana', cambia(w.lista(), 'v3', { email: 'vieja@prueba.test', phone: '8' })); ok(r.ok && w.ficha('v3').email === 'ana@prueba.test' && w.ficha('v3').phone === '8', 'un correo anterior es una pantalla de antes: se ignora sin error');
  w = mundo(); r = w.guarda('ana', cambia(w.lista(), 'v3', { prevEmails: ['eva@prueba.test'], notifEmail: 'eva@prueba.test' })); ok(igual(w.lista(), EQUIPO()), 'los correos anteriores y el de avisos no se ponen a mano');
  w = mundo(); w.guarda('ana', w.lista()); w.pidio.length = 0; const vieja = w.ses('ana'); mueve(w, 'ana', N); r = w.guarda('', l, { session: vieja }); ok(r.ok && w.ficha('v3').email === N && w.ficha('v3').prevEmails.join() === 'vieja@prueba.test,ana@prueba.test', 'el login ya lo cambió y la sesión es la de antes: se guarda, con el anterior en su historial');
  ok(w.pidio.length && !w.pidio.some(x => x.endsWith('!')), 'al login se le pregunta sin tener la hoja cerrada');
  w = mundo(); w.pide('ana', { action: 'getConfig', slim: 1 }); const s = mueve(w, 'ana', N); w.cache = {}; r = w.guarda('', l, { session: s }); ok(r.ok && w.ficha('v3').email === N, 'la sesión ya trae el correo nuevo y la lista el de antes: es la misma persona');
  w = mundo(); w.pide('ana', { action: 'getConfig', slim: 1 }); w.guarda('jefa', cambia(w.lista(), 'v3', { email: 'relevo@prueba.test' })); const s2 = mueve(w, 'ana', N); w.cache = {}; r = w.guarda('', cambia(w.lista(), 'v3', { phone: '0' }), { session: s2 }); ok(!r.ok && w.ficha('v3').phone === '3', 'si esa ficha ya es de otra persona, la nota de antes no vale');
}

/* 4. Primer ingreso */
{ let w = mundo(), l = cambia(w.lista(), 'v3', { notifEmail: 'ana@prueba.test', password: 'clave-1', notifSetupDone: true }), r = w.guarda('ana', l); ok(r.ok && w.ficha('v3').notifSetupDone && w.clave('v3', 'clave-1') && !JSON.stringify(w.cfg).includes('clave-1'), 'primer ingreso: guarda su contraseña fuera de la hoja y no vuelve a salir');
  w.guarda('ana', cambia(l, 'v3', { password: 'clave-2' })); ok(w.clave('v3', 'clave-1') && !w.clave('v3', 'clave-2'), 'primer ingreso: es una sola vez; después se cambia con la contraseña actual');
  w = mundo(); w.guarda('segundo', cambia(w.lista(), 'v2', { password: 'clave-1', notifSetupDone: true })); ok(!w.clave('v2', 'clave-1'), 'primer ingreso: no aplica a la ficha de un administrador');
  w = mundo(); r = w.guarda('ana', cambia(l, 'v3', { email: 'x@prueba.test', notifEmail: 'x@prueba.test' })); ok(w.ficha('v3').email === 'ana@prueba.test' && w.ficha('v3').notifEmail === 'ana@prueba.test' && w.clave('v3', 'clave-1') && w.ficha('v3').notifSetupDone, 'primer ingreso desde la página anterior con otro correo: queda la contraseña y sigue el correo con el que entra'); }

/* 5. Claves y valores de la hoja */
{ const mala = w => cambia(w.lista(), 'v3', { phone: '99' });
  for (const key of ['="vendors"', "'vendors", '+vendors', '-vendors', '@x', '=1', ' vendors', 'vendors\n', 'a-b', '1a', '', null, 5, ['vendors'], { a: 1 }, 'x'.repeat(61)]) for (const q of ['ana', '', 'jefa']) { const w = mundo(), antes = copia(w.cfg), r = w.guarda(q, mala(w), { key }); ok(!r.ok && igual(w.cfg, antes), 'clave mal escrita ' + JSON.stringify(key).slice(0, 20) + ' (' + (q || 'sin sesión') + '): no se escribe nada'); }
  for (const key of ['props', 'company', 'extcats', 'codigos', 'feedback', 'notifprefs', 'nomAjustes', 'regSol', 'reservas', 'ausencias', 'swaps', 'formcfg', 'rvIA', 'schedRatings', 'hospurlday', 'hospurlweek', 'hubTareas', 'adelantos']) { const w = mundo(), r = w.pide('', { action: 'saveConfig', key, value: [{ id: 1 }], robot: ROBOT }); ok(r.ok && w.cfg.some(f => f[0] === key && f[1] === '[{"id":1}]'), 'clave de siempre: ' + key); }
  for (const key of ['reviews_sync', 'reservasSync', 'reviews', 'schedules_2', 'claveNueva', 'pagos_anulados', 'cualquiera', '__proto__', 'constructor']) for (const q of ['jefa', 'ana', '']) { const w = mundo(), antes = JSON.stringify(w.cfg), r = w.pide(q, Object.assign({ action: 'saveConfig', key, value: [{ id: 1 }] }, q ? {} : { robot: ROBOT })); ok(!r.ok && /no existe/.test(r.error) && JSON.stringify(w.cfg) === antes, 'clave que nadie guarda por internet (' + (q || 'robot') + '): ' + key); }
  { const w = mundo(); w.cx.saveConfig('reservasSync', { a: 1 }); ok(w.cfg.some(f => f[0] === 'reservasSync'), 'los procesos del servidor guardan las suyas'); const r = w.pide('jefa', { action: 'saveConfig', key: 'pagos_2', value: [] }); ok(!r.ok && /recarga/.test(r.error), 'una página anterior que manda pagos por partes: se le pide recargar'); }
  for (const [v, lee] of [['=1+1', '=1+1'], ["'hola", "'hola"], ['+502 5555', '+502 5555'], ['- limpio', '- limpio'], ['@x', '@x'], [' =1', ' =1'], [5, 5], ['12.5', 12.5], [-3, -3], ['-3.5', -3.5], ['https://x.test/a', 'https://x.test/a'], [{ a: '=1' }, { a: '=1' }]]) { const w = mundo(); w.guarda('segundo', v, { key: 'hospurlday' }); w.guarda('segundo', v, { key: 'hospurlday' }); const r = w.pide('ana', { action: 'getConfig', slim: 1 }); ok(igual(r.data.hospurlday, lee) && w.cfg.filter(f => f[0] === 'hospurlday').length === 1, 'se lee lo que se mandó: ' + JSON.stringify(v)); }
  { const w = mundo(); w.pide('ana', { action: 'saveReport', data: { id: 'r1', propiedad: '=1+1', descripcion: '- todo bien', total: 75 } }); w.pide('jefa', { action: 'saveReport', data: { id: 'r1', propiedad: '=1+1', descripcion: "'cita", total: 75 } }); const rep = w.pide('ana', { action: 'getReport', id: 'r1' }).data.report; ok(rep.propiedad === '=1+1' && rep.descripcion === "'cita" && Number(rep.total) === 75, 'un reporte se lee como se escribió');
    w.pide('ana', { action: 'logEvento', tipo: '=1', detalle: '+x', usuario: "'a", extra: '-b' }); const b = w.pide('jefa', { action: 'getBitacora' }).data.eventos[0]; ok(b.tipo === '=1' && b.detalle === '+x' && b.usuario === "'a · ana@prueba.test" && b.extra === '-b', 'la bitácora se lee como se escribió');
    const hoy = new Date().toISOString().slice(0, 10); w.pide('segundo', { action: 'saveConfig', key: 'schedules', value: [{ id: '=1', fecha: hoy, propiedad: '-x', hora: '11:00', horaFin: '15:00' }] }); const s = w.pide('ana', { action: 'getConfig', slim: 1 }).data.schedules[0]; ok(s && s.id === '=1' && s.propiedad === '-x' && s.hora === '11:00', 'la programación se lee como se escribió'); }
  for (const extra of [['vendors', JSON.stringify([{ id: 'v9', email: 'v9@prueba.test', active: true }])], ['vendors_n', '1']]) { const w = mundo(); w.cfg.push(extra); const antes = copia(w.cfg);
    ok(igual(w.cx.epiVendors_(), EQUIPO()) && igual(w.pide('jefa', { action: 'getConfig', slim: 1 }).data.vendors, EQUIPO()) && igual(w.cx.epiPartes_(w.cfg)[0].lista, EQUIPO()), 'fila repetida (' + extra[0] + '): todas las lecturas ven la primera');
    for (const q of ['ana', 'jefa', 'robot']) { const cuerpo = { action: 'saveConfig', key: 'vendors', value: cambia(EQUIPO(), 'v3', { phone: '0' }) }, r = q === 'robot' ? w.pide('', Object.assign({ robot: ROBOT }, cuerpo)) : w.pide(q, cuerpo); ok(!r.ok && /dos filas/.test(r.error) && igual(w.cfg, antes), 'fila repetida (' + extra[0] + '), ' + q + ': no guarda, no borra y lo dice'); }
    ok(w.hojas.Bitacora.filter(f => /dos filas/.test(f[2])).length === 1, 'fila repetida: queda anotado una vez en la bitácora'); } }

/* 6. Quién es quién: el papel vigente */
{ let w = mundo(), r; w.guarda('jefa', cambia(cambia(w.lista(), 'v7', { notifEmail: 'nadie@prueba.test' }), 'v4', { prevEmails: ['otraapp@prueba.test'] })); const base = w.lista();
  for (const [q, id] of [['nadie', 'v7'], ['otraapp', 'v4']]) { r = w.guarda(q, cambia(cambia(w.lista(), 'v5', { tarifaLimpieza: 777 }), id, { avisoDias: 3, notifSetupDone: true, password: 'nueva123' })); ok(r.ok && igual(w.lista(), base) && !w.clave(id, 'nueva123'), 'por un correo de avisos o anterior: ni la lista, ni el aviso, ni el primer ingreso');
    r = w.guarda(q, cambia(w.lista(), id, { phone: '44' })); ok(r.ok && w.ficha(id).phone === '44', 'por un correo de avisos o anterior: el teléfono sí'); w.guarda('jefa', base);
    r = w.guarda(q, cambia(w.lista(), id, { email: q + '@prueba.test' })); ok(w.ficha(id).email !== q + '@prueba.test', 'por un correo de avisos o anterior: el correo no'); }
  w = mundo(); w.guarda('jefa', w.lista()); w.login['jefa@prueba.test'].apps.epi = 'tecnico_limpieza'; r = w.guarda('jefa', cambia(w.lista(), 'v5', { tarifaLimpieza: 1 })); ok(r.ok && r.data.soloMio && igual(w.lista(), EQUIPO()), 'si el login ya no lo tiene como principal, no guarda la lista');
  for (const q of ['jefa', 'marcado']) { w = mundo(); w.guarda(q, w.lista()); w.sinLogin = true; w.props.LOGIN_SECRETO = 'x'.repeat(40); r = w.guarda(q, cambia(w.lista(), 'v5', { tarifaLimpieza: 1 })); ok(!r.ok && /no contestó y no se guardó/.test(r.error) && igual(w.lista(), EQUIPO()), q + ': si el login no contesta, la lista no se guarda y lo dice'); }
  w = mundo(); w.guarda('jefa', w.lista()); const s = w.ses('jefa'); delete w.login['jefa@prueba.test']; r = w.guarda('', cambia(w.lista(), 'v5', { tarifaLimpieza: 1 }), { session: s }); ok(!r.ok && /vuelve a entrar/.test(r.error) && igual(w.lista(), EQUIPO()), 'si el login ya no reconoce la sesión, no guarda y pide entrar');
  /* Una sesión de antes del cambio de correo no devuelve la ficha al correo viejo */
  w = mundo(); w.pide('ana', { action: 'getConfig', slim: 1 }); const vieja = w.ses('ana'), cache = copia(w.cache), p = w.login['ana@prueba.test']; delete w.login['ana@prueba.test']; w.login['nueva@prueba.test'] = Object.assign({}, p, { email: 'nueva@prueba.test' });
  w.guarda('jefa', cambia(w.lista(), 'v3', { email: 'nueva@prueba.test', prevEmails: ['vieja@prueba.test', 'ana@prueba.test'] })); for (const nota of [null, 'v3|nueva@prueba.test']) { Object.assign(w.cache, cache); if (nota) w.props['EPI_FICHA_' + p.user_id] = nota; for (const mudo of [false, true]) { w.mudo = mudo; w.guarda('', cambia(w.lista(), 'v3', { email: 'ana@prueba.test', phone: '5' + mudo }), { session: vieja }); ok(w.ficha('v3').email === 'nueva@prueba.test' && w.ficha('v3').phone === '5' + mudo, 'una sesión con el correo anterior guarda el teléfono y no cambia el correo'); } }
  /* Con qué papel lo ve el servidor */
  for (const [q, y] of [['jefa', [true, 'control', 'v1']], ['marcado', [true, 'ficha', 'v7']], ['segundo', [false, '', 'v2']], ['ana', [false, '', 'v3']], ['nadie', [false, '', '']]]) { w = mundo(); const a = w.pide(q, { action: 'getConfig', slim: 1 }).data.yo, b = w.pide(q, { action: 'miPapel' }).data; ok(igual([a.principal, a.por, a.ficha], y) && igual(a.principal ? Object.assign({}, a, { repetida: '' }) : a, (({ accesos, ...x }) => x)(b)) && !!b.accesos === a.principal, q + ': el servidor dice con qué papel lo ve'); }
  w = mundo(); ok(!('yo' in w.pide('', { action: 'getConfig', slim: 1, robot: ROBOT }).data) && !w.pide('', { action: 'miPapel' }).ok, 'sin sesión no hay papel que decir'); w.pide('jefa', { action: 'getConfig', slim: 1 }); w.sinLogin = true; r = w.pide('jefa', { action: 'miPapel' }); ok(!r.ok && /no contestó/.test(r.error), 'la comprobación del papel no usa una respuesta guardada'); }

  /* Quien ya no está activo no pasa, aunque su sesión siga guardada */
  for (const [n, cambio] of [['suspendido en el login', { estado: 'suspendido' }], ['inactivo en el login', { active: false }], ['con otro estado', { estado: 'Baja' }]]) { const w = mundo(); w.pide('jefa', { action: 'getConfig', slim: 1 }); Object.assign(w.login['jefa@prueba.test'], cambio); const l = cambia(w.lista(), 'v3', { phone: '77' }), a = w.guarda('jefa', l), b = w.pide('jefa', { action: 'guardarEquipo', value: l }), c = w.pide('jefa', { action: 'miPapel' }); ok([a, b, c].every(r => !r.ok && /no está activo/.test(r.error)) && igual(w.lista(), EQUIPO()), n + ': no guarda la lista del equipo'); }
  { const w = mundo(); w.cfg[0][1] = JSON.stringify(cambia(EQUIPO(), 'v1', { active: false })); const antes = w.lista(), r = w.guarda('jefa', cambia(antes, 'v3', { phone: '77' })); ok(!r.ok && /sin_permiso/.test(r.error) && igual(w.lista(), antes) && !w.pide('baja', { action: 'miPapel' }).ok, 'con la ficha desactivada: tampoco'); }
  { const w = mundo(); Object.assign(w.login['jefa@prueba.test'], { estado: 'Activo' }); ok(w.guarda('jefa', cambia(w.lista(), 'v3', { phone: '77' })).ok && w.ficha('v3').phone === '77', 'activo: guarda, como siempre'); }
  /* La fila repetida se le dice solo al principal, y solo la clave */
  for (const [q, dice] of [['jefa', true], ['marcado', true], ['segundo', false], ['ana', false]]) { const w = mundo(); w.cfg.push(['vendors_n', '9']); const r = w.pide(q, { action: 'miPapel' }); ok(r.ok && (dice ? r.data.repetida === 'vendors_n' : !('repetida' in r.data)), 'fila repetida, ' + q + ': ' + (dice ? 'se le dice cuál' : 'no se le dice')); }
  /* La lista en un solo pedido */
  { const eq = (w, q, value, mas) => w.pide(q, Object.assign({ action: 'guardarEquipo', value }, mas)), l = cambia(EQUIPO(), 'v3', { tarifaLimpieza: 55 }), grande = EQUIPO().map(v => Object.assign(v, { foto: 'data:image/jpeg;base64,' + 'B'.repeat(17000) }));
    let w = mundo(), r = eq(w, 'jefa', l); ok(r.ok && r.data.saved && igual(w.lista(), l), 'un pedido: el principal guarda la lista');
    w = mundo(); r = eq(w, '', l, { robot: ROBOT }); ok(r.ok && igual(w.lista(), l), 'un pedido: el robot también');
    w = mundo(); ok(eq(w, '', l).error === 'session' && igual(w.lista(), EQUIPO()), 'un pedido: sin sesión no');
    for (const q of ['ana', 'segundo']) { w = mundo(); r = eq(w, q, l); ok(r.ok && r.data.soloMio && igual(w.lista(), EQUIPO()), 'un pedido, ' + q + ': solo lo suyo, igual que por partes'); }
    w = mundo(); r = eq(w, 'jefa', grande); const partes = w.cfg.filter(f => /^vendors(_\d+)?$/.test(f[0]) && f[1] !== '[]').length; ok(r.ok && partes > 2 && igual(w.lista(), grande) && w.cfg.every(f => String(f[1]).length < 50000), 'un pedido: el servidor la reparte en ' + partes + ' celdas');
    r = eq(w, 'jefa', EQUIPO()); ok(r.ok && igual(w.lista(), EQUIPO()) && w.cfg.filter(f => /^vendors_\d+$/.test(f[0])).every(f => f[1] === '[]'), 'un pedido: al encoger, las celdas que sobran quedan vacías');
    w = mundo(); r = eq(w, 'jefa', l.concat(copia(l[2]))); ok(r.ok && igual(w.lista(), l), 'un pedido: una persona repetida igual entra una vez');
    for (const [n, v] of [['repetida con otros datos', l.concat(Object.assign({}, l[2], { phone: '0' }))], ['vacía', []], ['sin lista', null], ['con una ficha sin número', l.concat({ name: 'x' })], ['encogida', l.slice(0, 2)]]) { w = mundo(); r = eq(w, 'jefa', v); ok(!r.ok && igual(w.lista(), EQUIPO()), 'un pedido, lista ' + n + ': no se guarda nada'); }
    w = mundo({ cfg: [['vendors', JSON.stringify(EQUIPO().slice(0, 3))], ['vendors_2', '[{"id":"v4"'], ['vendors_n', '2']] }); let antes = JSON.stringify(w.cfg); ok(!eq(w, 'jefa', l).ok && JSON.stringify(w.cfg) === antes, 'un pedido: si una celda no se puede leer, no se guarda encima');
    w = mundo(); w.cfg.push(['vendors_n', '1']); antes = JSON.stringify(w.cfg); r = eq(w, 'jefa', l); ok(!r.ok && /dos filas/.test(r.error) && JSON.stringify(w.cfg) === antes, 'un pedido: con una fila repetida no se guarda nada');
    w = mundo(); eq(w, 'jefa', cambia(l, 'v3', { password: 'clave-de-prueba' })); ok(!/password|clave-de-prueba/.test(JSON.stringify(w.cfg)) && w.clave('v3', 'clave-de-prueba'), 'un pedido: la contraseña no queda en la hoja'); }

/* 7. Con las pantallas: la lista repartida en varias partes */
(async () => {
  for (const [nombre, archivo] of PAGINAS) {
    const src = fs.readFileSync(archivo, 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); return src.slice(i, src.indexOf(fin, i) + fin.length); };
    const grande = () => { const l = EQUIPO().map((v, i) => (i < 5 ? Object.assign(v, { foto: 'data:image/jpeg;base64,' + 'B'.repeat(17000) }) : v)); return [['vendors', JSON.stringify(l.slice(0, 2))], ['vendors_2', JSON.stringify(l.slice(2, 4))], ['vendors_3', JSON.stringify(l.slice(4))], ['vendors_n', '3']]; };
    const pantalla = (w, quien) => { const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, VENDORS_NO: '', console: { error() {} }, ls_set() {}, v_sinClave: x => x, apiCall: async (action, p) => { const j = w.pide(quien, Object.assign({ action }, copia(p))); if (!j.ok) throw new Error(j.error); return j.data; } });
      vm.runInContext('var V_SHARD_MAX=40000;' + (src.includes('function v_shard(') ? corta('function v_shard(', '\n}\n') : '') + corta('async function saveConfigItem(', '\n}\n') + '\nthis.f=saveConfigItem;', cx); return l => cx.f('vendors', l); };
    let w = mundo({ cfg: grande() }), antes = w.lista(), r = await pantalla(w, 'ana')(cambia(antes, 'v3', { phone: '12' })); ok(r !== false && igual(w.lista(), cambia(antes, 'v3', { phone: '12' })), nombre + ': una persona del equipo guarda lo suyo con la lista en 3 partes');
    w = mundo({ cfg: grande() }); const f = 'data:image/jpeg;base64,' + 'C'.repeat(36000); r = await pantalla(w, 'eva')(cambia(antes, 'v4', { foto: f })); ok(r !== false && igual(w.lista(), cambia(antes, 'v4', { foto: f })) && w.cfg.every(x => String(x[1]).length < 50000), nombre + ': una foto que ya no cabe en su parte se reparte sin perder a nadie');
    w = mundo({ cfg: grande() }); r = await pantalla(w, 'jefa')(cambia(antes, 'v3', { isSupervisor: true }).filter(v => v.id !== 'v5')); ok(r !== false && igual(w.lista(), cambia(antes, 'v3', { isSupervisor: true }).filter(v => v.id !== 'v5')), nombre + ': el administrador principal guarda la lista entera');
    if (nombre === PAGINAS[0][0]) for (let corte = 0; corte < 3; corte++) { w = mundo({ cfg: grande() }); let n = 0; const pide = w.pide; w.pide = (q, c) => (n++ >= corte ? { ok: false, error: 'sin red' } : pide(q, c)); const l = cambia(antes, 'v1', { foto: 'data:image/jpeg;base64,' + 'D'.repeat(30000) }); r = await pantalla(w, 'jefa')(l); ok(igual(w.lista(), r === false ? antes : l) && (corte ? n === 1 && r !== false : r === false), nombre + ': con un corte en el pedido ' + (corte + 1) + ', la lista queda entera y la pantalla sabe cuál'); }
    if (nombre === PAGINAS[0][0]) { const m = vm.createContext({}); vm.runInContext(corta('function v_quedoFuera(', '\n}\n') + 'this.f = v_quedoFuera;', m);
      for (const [q, id, x, fuera, m2] of [['ana', 'v3', { phone: '1' }, false, 'su teléfono'], ['ana', 'v3', { prevEmails: ['x@prueba.test'] }, true, 'un correo anterior'], ['ana', 'v5', { tarifaLimpieza: 1 }, true, 'la tarifa de otra persona'], ['segundo', 'v3', { avisoDias: 3 }, false, 'la anticipación del aviso'], ['segundo', 'v3', { salarioBase: 9 }, true, 'un salario'], ['segundo', 'v9', { alta: 1 }, true, 'un usuario nuevo'], ['jefa', 'v3', { salarioBase: 9 }, false, 'un salario']]) {
        w = mundo({ cfg: grande() }); const l = x.alta ? antes.concat({ id: 'v9', email: 'v9@prueba.test', active: true }) : cambia(antes, id, x); r = await pantalla(w, q)(l); ok(m.f(antes, l, r) === fuera && igual(w.lista(), fuera ? antes : l), q + ' cambia ' + m2 + ': ' + (fuera ? 'no queda, y la pantalla lo sabe' : 'queda')); } }
    w = mundo({ cfg: grande() }); r = await pantalla(w, 'nadie')(antes.slice(0, 3)); ok((r === false || nombre !== PAGINAS[0][0]) && igual(w.lista(), antes), nombre + ': si el servidor dice que no, la lista no se toca' + (nombre === PAGINAS[0][0] ? ' y la pantalla lo sabe' : ''));
  }
  /* Entrar con la cuenta: cuántas personas faltan (solo números) y a quién se le pide crear su contraseña */
  { const w = mundo(), H = ['user_id', 'email', 'email_alterno', 'estado', 'perm_epi', 'password_hash'], h = c => w.cx.claveHash_(c), T = '@prueba.test';
    w.hojas.Usuarios = [H, ['U0', 'jefa' + T, '', 'activo', 'admin_principal', h('larga-1')], ['U2', 'Ana' + T, '', 'activo', 'tecnico_limpieza', ''], ['U3', 'eva' + T, '', 'suspendido', 'supervisor', h('x')], ['U5', 'otro' + T, 'ext' + T, 'activo', '', h('x')], ['U6', 'marcado' + T, '', 'activo', 'admin_secundario', h('x')]];
    const n = { activos: 6, listos: 2, sinCuenta: 1, sinPermiso: 1, suspendidos: 1, sinClaveNueva: 1, faltan: 4 }, c = (q, m) => w.pide(q, Object.assign({ action: 'cuentaAccesos' }, m));
    ok(igual(c('', { robot: ROBOT }).data, n) && igual(c('jefa').data, n) && igual(w.pide('jefa', { action: 'miPapel' }).data.accesos, n), 'cuentas: solo números, para el robot y el administrador principal'); ok(['ana', 'eva', 'segundo', ''].every(q => !c(q).ok) && !w.pide('segundo', { action: 'miPapel' }).data.accesos, 'cuentas: nadie más las pide');
    w.cx.epiClaveVendorOk_ = (v, x) => x === 'vieja'; const entra = (e, x) => w.pide('', { action: 'loginEpi', email: e, clave: x }).data;
    w.pidio.length = 0; const a = entra('ana', 'vieja'); ok(a.ok && a.vendor.email === 'ana' + T && a.otra === true && !w.pidio.length, 'entrar con usuario sin arroba y la contraseña anterior: responde con su correo, sin preguntarle al login');
    w.hojas.Usuarios[2][5] = h('vieja'); ok(entra('ana', 'vieja').otra === false, 'si su cuenta abre con la misma, entra directo'); w.hojas.Usuarios[2][5] = 'codigo|1|x'; ok(entra('ana', 'vieja').otra === false && entra('segundo', 'vieja').otra === false, 'con un código temporal o sin cuenta, decide el login');
    delete w.hojas.Usuarios; ok(c('jefa').data.error && entra('ana', 'vieja').ok, 'si Control de usuarios no se puede leer, se entra igual'); }
  /* Con sesión y sin acceso a Epi */
  { const con = f => { const w = mundo(); w.login['nadie@prueba.test'].apps = {}; f && f(w); return w; }, acc = ['getConfig', 'getAll', 'getReport', 'deleteReport', 'saveConfig', 'guardarPagos', 'getBitacora', 'logEvento', 'syncReservas', 'guardarEquipo'];
    let w = con(), antes = JSON.stringify(w.cfg); ok(acc.every(a => w.pide('nadie', { action: a, key: 'props', value: [] }).error === 'sin_permiso') && JSON.stringify(w.cfg) === antes, 'con sesión y sin acceso a Epi: no lee ni guarda');
    ok(w.pide('nadie', { action: 'miPapel' }).ok && w.pide('nadie', { action: 'saveReport', data: { id: 5, categoria: 'Ajuste', total: 5 } }).data.saved, 'pero un trabajo hecho sí llega');
    w = con(w => { w.login['nadie@prueba.test'].apps = { hola: 'admin_principal' }; }); ok(['getConfig', 'getAll'].every(action => w.pide('nadie', { action }).ok) && acc.filter(a => !/^get(Config|All)$/.test(a)).concat('getHeavy').every(a => w.pide('nadie', { action: a, key: 'hubTareas', value: [] }).error === 'sin_permiso') && JSON.stringify(w.cfg) === antes, 'el administrador de otra app solo lee lo de Hoy en el Hub, y no guarda');
    w = con(w => { w.login['nadie@prueba.test'].apps = { mi: 'socio' }; }); ok(w.pide('nadie', { action: 'getConfig' }).error === 'sin_permiso', 'quien en otra app no es administrador, no');
    for (const papel of ['administrativo', 'sin_admin', 'admin', 'ADMIN_PRINCIPAL', 'admin_principal_x']) { w = con(w => { w.login['nadie@prueba.test'].apps = { mi: papel }; }); if (!['getConfig', 'getAll'].every(action => w.pide('nadie', { action }).error === 'sin_permiso')) ok(false, 'un papel de otra app que solo se parece a administrador (' + papel + ') no lee'); }
    ok(['admin_principal', 'admin_secundario'].every(papel => { w = con(w => { w.login['nadie@prueba.test'].apps = { mi: papel }; }); return ['getConfig', 'getAll'].every(action => w.pide('nadie', { action }).ok); }), 'lo de Hoy lo leen solo los papeles de administrador de otra app, con su nombre exacto');
    w = con(w => { const l = w.lista(); l[2].notifEmail = 'nadie@prueba.test'; w.cfg.find(f => f[0] === 'vendors')[1] = JSON.stringify(l); }); ok(w.pide('nadie', { action: 'getConfig', slim: 1 }).ok, 'quien tiene su ficha por otro correo suyo, también');
    for (const q of ['jefa', 'segundo', 'ana', 'eva', 'ext']) if (!mundo().pide(q, { action: 'getConfig', slim: 1 }).ok) ok(false, q + ' sigue leyendo'); }
  /* El login contesta otra cosa: la firma se revisa aquí; un «no» de verdad se recuerda */
  { const firma = w => { const c = Buffer.from(JSON.stringify({ e: 'ana@prueba.test', exp: Date.now() + 1e6, apps: { epi: 'tecnico_limpieza' } })).toString('base64url'); w.cx.Utilities.base64DecodeWebSafe = t => Buffer.from(t, 'base64url'); return c + '.' + crypto.createHmac('sha256', 's3').update(c).digest('base64url'); };
    for (const [e, entra] of [['ocupado', true], ['', true], ['session', false], ['no_user', false], ['suspended', false]]) { const w = mundo({ props: { LOGIN_SECRETO: 's3' } }); w.loginDice = e || ' '; const r = w.pide('', { session: firma(w), action: 'getConfig', slim: 1 }), no = Object.keys(w.cache).some(k => k.startsWith('ses_') && w.cache[k] === '-'); ok(r.ok === entra && no === !entra, 'login responde «' + e + '»: ' + (entra ? 'se revisa la firma aquí y no se guarda un «no»' : 'la sesión no vale')); }
    const w = mundo(); w.loginDice = 'ocupado'; w.pide('ana', { action: 'getConfig' }); w.loginDice = ''; ok(w.pide('ana', { action: 'getConfig', slim: 1 }).ok, 'y sin la llave, el siguiente pedido vuelve a preguntar'); }
  /* «Comprobar mi papel»: sin un número claro de cuentas se dice, nunca se toma por cero */
  { const app = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8'), f = new Function(/  function cuentasDe\(c\)\{.*\}\n/.exec(app)[0] + 'return cuentasDe;')();
    ok(f({ faltan: 0, activos: 6 }).faltan === 0 && f({ faltan: 5, activos: 6 }).faltan === 5, 'mi papel: con números, los muestra');
    ok([undefined, null, {}, { error: 'x', faltan: 0, activos: 6 }, { faltan: '0', activos: 6 }, { faltan: 0, activos: 0 }, { faltan: 0 }].every(c => /No se pudo contar/.test(f(c).error)) && /cuentas:cuentasDe\(d\.accesos\)/.test(app), 'mi papel: sin un número claro, dice que no se pudo contar'); }
  console.log(bien + ' bien'); process.exit(fallo);
})();
