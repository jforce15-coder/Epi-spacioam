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
  const w = { cfg: o.cfg || [['vendors', JSON.stringify(EQUIPO())], ['vendors_n', '1'], ['company', '{}']], props: {}, cache: {}, login: {}, mudo: false, pidio: [] };
  Object.keys(ROL).forEach((k, i) => { w.login[k + '@prueba.test'] = { user_id: 'U' + i, email: k + '@prueba.test', apps: { epi: ROL[k] } }; });
  w.login['otraapp@prueba.test'].apps.mi = 'admin_principal';
  const hoja = nombre => ({
    getDataRange: () => ({ getValues: () => (nombre === 'Config' ? w.cfg.map(f => f.slice()) : [['']]) }), getLastRow: () => (nombre === 'Config' ? w.cfg.length : 1), getLastColumn: () => 2,
    getRange: (f, c) => ({ setValue: v => { if (String(v).length > 50000) throw new Error('celda llena'); if (nombre === 'Config') { while (w.cfg.length < f) w.cfg.push(['', '']); w.cfg[f - 1][c - 1] = v; } }, setValues() {}, getValues: () => [['']] }),
    appendRow: f => { if (nombre === 'Config') w.cfg.push(f.slice()); }, setFrozenRows() {}
  });
  let candado = false;
  const lock = { tryLock: () => (candado = true), waitLock: () => { candado = true; }, releaseLock: () => { candado = false; }, hasLock: () => candado };
  const almacen = m => ({ getProperty: k => (k in m ? m[k] : null), setProperty: (k, v) => { m[k] = String(v); }, deleteProperty: k => { delete m[k]; }, getProperties: () => m });
  const resp = t => ({ getContentText: () => t, getResponseCode: () => 200 });
  const cx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, Logger: { log() {} },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(), sleep() {}, formatDate: d => new Date(d).toISOString().slice(0, 10), base64EncodeWebSafe: b => buf(b).toString('base64url'),
      computeDigest: (a, d) => con(crypto.createHash('sha256').update(buf(d)).digest()), computeHmacSha256Signature: (d, k) => con(crypto.createHmac('sha256', buf(k)).update(buf(d)).digest()), newBlob: b => ({ getBytes: () => con(buf(b)), getDataAsString: () => buf(b).toString() }) },
    PropertiesService: { getScriptProperties: () => almacen(w.props) }, LockService: { getScriptLock: () => lock, getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in w.cache ? w.cache[k] : null), getAll: ks => Object.fromEntries(ks.filter(k => k in w.cache).map(k => [k, w.cache[k]])), put: (k, v) => { w.cache[k] = String(v); }, putAll: m => Object.assign(w.cache, m), remove: k => { delete w.cache[k]; } }) },
    ContentService: { MimeType: { JSON: 1, TEXT: 2 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: hoja, insertSheet: hoja }) }, DriveApp: {}, MailApp: {}, GmailApp: {}, ScriptApp: { getProjectTriggers: () => [] }, Session: {},
    UrlFetchApp: { fetch: (u, p) => {
      const b = JSON.parse(p.payload), s = String(b.session || '').replace('firmada.', ''), yo = Object.values(w.login).find(x => x.user_id === s); w.pidio.push(b.action + (candado ? '!' : ''));
      if (b.action === 'verify') return resp(JSON.stringify(yo ? { ok: true, profile: yo } : { ok: false, error: 'session' }));
      if (w.mudo) throw new Error('sin red');
      const de = w.login[String(b.email).toLowerCase()]; return resp(JSON.stringify(!de ? { ok: false, error: 'no_user' } : de.user_id === s ? { ok: true, profile: de } : { ok: false, error: 'forbidden' }));
    } }
  });
  fs.readdirSync(DIR).filter(f => f.endsWith('.js')).forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), cx, { filename: f }));
  cx.SES_ROBOT_HASH_ = crypto.createHash('sha256').update(ROBOT).digest('hex');
  Object.assign(w.props, { ADELANTOS_RESTAURADOS_20261101: '1', EPI_REVERTIR_LOTE_20261108: '1', EPI_PAGOS_RESTAURADOS_20261126: '1' }, o.props);
  w.ses = quien => (quien ? 'firmada.' + w.login[quien + '@prueba.test'].user_id : undefined);
  w.pide = (quien, cuerpo) => JSON.parse(cx.route({ postData: { contents: JSON.stringify(Object.assign({ session: w.ses(quien) }, cuerpo)) } }).t);
  w.lista = () => { const m = Object.fromEntries(w.cfg), n = parseInt(m.vendors_n, 10) || 1; let l = []; for (let i = 1; i <= n; i++) l = l.concat(JSON.parse(m[i === 1 ? 'vendors' : 'vendors_' + i] || '[]')); return l; };
  w.ficha = id => w.lista().find(v => v.id === id);
  w.guarda = (quien, lista, mas) => w.pide(quien, Object.assign({ action: 'saveConfig', key: 'vendors', value: lista }, mas));
  w.clave = (id, c) => cx.epiClaveVendorOk_({ id }, c);
  w.cx = cx; return w;
}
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
  w = mundo(); w.guarda(q, [], { key: 'vendors_n', value: 9 }); w.guarda(q, [{ id: 'v9' }], { key: 'vendors_2' }); ok(igual(w.lista(), EQUIPO()) && Object.fromEntries(w.cfg).vendors_n === '1' && !w.cfg.some(f => f[0] === 'vendors_2'), q + ': no cambia el tamaño ni agrega partes');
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
  for (const [q, m] of [['baja', 'quien está de baja'], ['nadie', 'quien no está en la lista'], ['otraapp', 'quien solo es principal en otra app']]) { w = mundo(); r = w.guarda(q, cambia(w.lista(), 'v6', { phone: '0', active: true })); ok(!r.ok && /no está en la lista/.test(r.error) && igual(w.lista(), EQUIPO()), m + ': no guarda, y se lo dice'); }
  w = mundo(); r = w.pide('jefa', { action: 'saveConfig', key: 'adminpin', value: '1234' }); ok(!r.ok && !('EPI_ADMIN_PIN' in w.props), 'el PIN sigue sin guardarse por aquí');
  for (const key of ['ausencias', 'swaps', 'feedback', 'regSol', 'adelantos', 'codigos', 'hubTareas']) { w = mundo(); r = w.guarda('ana', [{ id: 1 }], { key }); ok(r.ok && w.cfg.some(f => f[0] === key), 'el trabajo diario sigue igual: ' + key); } }

/* 3. El correo propio: solo si el login ya lo tiene */
{ const N = 'nueva@prueba.test', mueve = (w, q, a) => { const p = w.login[q + '@prueba.test']; delete w.login[q + '@prueba.test']; w.login[a] = Object.assign({}, p, { email: a }); return 'firmada.' + p.user_id; };
  let w = mundo(), l = cambia(w.lista(), 'v3', { email: N, phone: '8' }), r = w.guarda('ana', l); ok(!r.ok && /administrador/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test' && w.ficha('v3').phone === '8', 'sin que el login lo tenga, el correo no cambia y lo dice; el teléfono sí');
  w = mundo(); w.mudo = true; r = w.guarda('ana', l); ok(!r.ok && /no contestó/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test', 'si el login no contesta, el correo tampoco cambia');
  w = mundo(); r = w.guarda('ana', cambia(w.lista(), 'v3', { email: 'eva@prueba.test' })); ok(!r.ok && /en uso/.test(r.error) && w.ficha('v3').email === 'ana@prueba.test', 'el correo de otra persona no se puede tomar');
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

/* 5. Con las pantallas: la lista repartida en varias partes */
(async () => {
  for (const [nombre, archivo] of PAGINAS) {
    const src = fs.readFileSync(archivo, 'utf8'), corta = (m, fin) => { const i = src.indexOf(m); return src.slice(i, src.indexOf(fin, i) + fin.length); };
    const grande = () => { const l = EQUIPO().map((v, i) => (i < 5 ? Object.assign(v, { foto: 'data:image/jpeg;base64,' + 'B'.repeat(17000) }) : v)); return [['vendors', JSON.stringify(l.slice(0, 2))], ['vendors_2', JSON.stringify(l.slice(2, 4))], ['vendors_3', JSON.stringify(l.slice(4))], ['vendors_n', '3']]; };
    const pantalla = (w, quien) => { const cx = vm.createContext({ IS_CLAUDE_SANDBOX: false, VENDORS_NO: '', console: { error() {} }, ls_set() {}, v_sinClave: x => x, apiCall: async (action, p) => { const j = w.pide(quien, Object.assign({ action }, copia(p))); if (!j.ok) throw new Error(j.error); return j.data; } });
      vm.runInContext('var V_SHARD_MAX=40000;' + corta('function v_shard(', '\n}\n') + corta('async function saveConfigItem(', '\n}\n') + '\nthis.f=saveConfigItem;', cx); return l => cx.f('vendors', l); };
    let w = mundo({ cfg: grande() }), antes = w.lista(), r = await pantalla(w, 'ana')(cambia(antes, 'v3', { phone: '12' })); ok(r !== false && igual(w.lista(), cambia(antes, 'v3', { phone: '12' })), nombre + ': una persona del equipo guarda lo suyo con la lista en 3 partes');
    w = mundo({ cfg: grande() }); const f = 'data:image/jpeg;base64,' + 'C'.repeat(36000); r = await pantalla(w, 'eva')(cambia(antes, 'v4', { foto: f })); ok(r !== false && igual(w.lista(), cambia(antes, 'v4', { foto: f })) && w.cfg.every(x => String(x[1]).length < 50000), nombre + ': una foto que ya no cabe en su parte se reparte sin perder a nadie');
    w = mundo({ cfg: grande() }); r = await pantalla(w, 'jefa')(cambia(antes, 'v3', { isSupervisor: true }).filter(v => v.id !== 'v5')); ok(r !== false && igual(w.lista(), cambia(antes, 'v3', { isSupervisor: true }).filter(v => v.id !== 'v5')), nombre + ': el administrador principal guarda la lista entera');
    w = mundo({ cfg: grande() }); r = await pantalla(w, 'nadie')(antes.slice(0, 3)); ok((r === false || nombre !== PAGINAS[0][0]) && igual(w.lista(), antes), nombre + ': si el servidor dice que no, la lista no se toca' + (nombre === PAGINAS[0][0] ? ' y la pantalla lo sabe' : ''));
  }
  console.log(bien + ' bien'); process.exit(fallo);
})();
