/* Cambiar el correo en Epi (app.jsx), con dobles y sin red: corre las dos funciones que lo cambian tal cual («Correos sin
   recibir» y «Datos de contacto») y revisa que esperen al login y que, si dice que no, se vea el motivo y no se guarde nada.
   node .github/correo-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'app.jsx'), 'utf8');
const corta = (s, marca, fin) => { const i = s.search(marca); return i < 0 ? '' : s.slice(i, s.indexOf(fin, i) + fin.length); };
const AYUDA = src.slice(src.indexOf('function epiEsperar('), src.indexOf('function BounceGate('));
const GUARDAR = corta(src.slice(src.indexOf('function BounceGate(')), /^  (async )?function guardar\(/m, '\n  }\n');
const CUENTA = src.slice(src.indexOf('function VendorAccount('));
const CONTACTO = corta(CUENTA, /^  function saMirror\(/m, '\n') + corta(CUENTA, /^  (async )?function saveContact\(/m, '\n  }\n');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
process.exitCode = 1;   // si algo se queda colgado antes del final, la revisión falla
process.on('unhandledRejection', () => {});   // un rechazo que nadie espera se cuenta en el caso, no tumba la prueba
async function caso(donde, nuevo, resp, tel, o = {}) {
  const v = { err: '', bien: false, lista: null, login: [], campo: nuevo, preguntas: [] }, guarda = (o.guarda || []).slice();
  const vendor = { id: 1, email: 'ana@prueba.test', phone: '1' }, ANTES = [{ id: 1, email: 'ana@prueba.test' }, { id: 2, email: 'eva@prueba.test' }];
  const lista = { current: ANTES };
  const cx = vm.createContext({ vendor, allVendors: ANTES, lista, em: 'ana@prueba.test', fallos: 2, nuevo, email: nuevo, phone: tel || '1', enviando: false, setEnviando: x => { v.espera = x; }, login: { current: { aceptado: '', duda: null } }, VENDORS_SAFE: !o.sinLista, Promise, setTimeout: (f, ms) => { if (ms === 30000 && v.colgado) f(); if (ms === 15000 && v.mudo) f(); }, setNuevo: x => { v.campo = x; }, setEmail: x => { v.campo = x; }, setCampo: x => { cx.nuevo = cx.email = x; }, localStorage: { setItem() {}, getItem: k => (o.mia && k === 'sam_sess' ? JSON.stringify({ vendor: { id: o.mia } }) : null) },
    setErr: x => { v.err = x; }, setMode: x => { v.bien = x === 'done'; }, setCtMsg: x => { v.err = x && !x.ok ? x.t : ''; v.bien = !!(x && x.ok); }, onSvV: async x => { v.lista = x; const g = guarda.length ? guarda.shift() : true; if (g instanceof Error) throw g; return g; } });
  cx.window = { SAAuth: { setEmail: async (a, b) => { v.login.push(a + '>' + b); lista.current = ANTES.concat({ id: 3, email: 'luz@prueba.test' }); const x = Array.isArray(resp) ? resp.shift() : resp; v.colgado = x === 'tarde'; if (x instanceof Error) throw x; return x === 'tarde' ? new Promise(() => {}) : x; },
    profile: async m => { v.preguntas.push(m); const x = o.perfil ? o.perfil(m, v.login.length) : { ok: false, error: 'no_user' }; v.mudo = x === 'tarde'; return v.mudo ? new Promise(() => {}) : x; } }, SASesion: { perfilRapido: () => ({ user_id: 'U1', email: o.sesion || 'ana@prueba.test', apps: { epi: o.rol || 'admin_principal' } }) } };
  if (o.sinLogin) delete cx.window.SAAuth;
  vm.runInContext(AYUDA + (donde === 'guardar' ? GUARDAR : CONTACTO) + '\nthis.f = ' + donde + '; this.aviso = epiAvisoCorreo;', cx); v.aviso = cx.aviso;
  for (let i = 0; i < (o.veces || 1); i++) { if (i && o.luego) cx.setCampo(o.luego); try { await cx.f(); } catch (x) { v.roto = true; } await new Promise(r => setImmediate(r)); } v.vendor = vendor; return v;
}
const DUDA = /^No sabemos si el correo ya cambió/, N = 'nuevo@prueba.test', A = 'ana@prueba.test', de = (id, mail) => ({ ok: true, profile: { user_id: id, email: mail } });
(async () => {
  for (const [f, m] of [['guardar', 'Correos sin recibir'], ['saveContact', 'Datos de contacto']]) {
    for (const [r, txt, q] of [[{ ok: false, error: 'forbidden' }, /administrador/, 'lo cambia un administrador'], [{ ok: false, error: 'email_taken' }, /en uso/, 'ya está en uso'], [{ ok: false, error: 'no_user' }, /Vuelve a entrar/, 'no lo encuentra'], [{ ok: false, error: 'session' }, /sesión terminó/, 'la sesión terminó'], [{ ok: false, error: 'x' }, DUDA, 'otro error'], [new Error('red'), DUDA, 'sin conexión'], ['tarde', DUDA, 'no contestó en 30 segundos']]) {
      const v = await caso(f, 'nuevo@prueba.test', r, '2'), sabe = r.error && r.error !== 'x'; ok(txt.test(v.err) && !v.bien && !v.lista && v.vendor.email === 'ana@prueba.test' && v.vendor.phone === '1' && v.campo === (!sabe ? 'nuevo@prueba.test' : f === 'guardar' ? '' : 'ana@prueba.test'), m + ': el login no lo cambió (' + q + '), se ve el motivo, ' + (sabe ? 'el campo vuelve a como estaba' : 'queda lo escrito para tocar otra vez') + ' y no se guarda nada');
    }
    let v = await caso(f, 'nuevo@prueba.test', { ok: true });
    ok(v.bien && !v.err && v.lista && v.lista[0].email === 'nuevo@prueba.test' && v.lista[0].prevEmails.join() === 'ana@prueba.test' && v.vendor.email === 'nuevo@prueba.test' && v.login.join() === 'ana@prueba.test>nuevo@prueba.test', m + ': el login aceptó, queda el nuevo y se conserva el anterior');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { sinLista: true }); ok(/todavía no carga/.test(v.err) && !v.bien && !v.lista && !v.login.length, m + ': sin la lista del equipo cargada, no se le pide nada al login');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false] }); ok(/ya cambió, pero faltó/.test(v.err) && !v.bien && v.vendor.email === 'ana@prueba.test', m + ': el login aceptó y la lista no se guardó, lo dice y no dice listo');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false, true], veces: 2 }); ok(v.bien && v.login.length === 1 && v.lista[0].prevEmails.join() === 'ana@prueba.test', m + ': al tocar otra vez se guarda la lista sin pedir el correo de nuevo');
    { const w = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false, true], veces: 2, luego: 'ana@prueba.test' }); ok(w.login.join() === 'ana@prueba.test>nuevo@prueba.test,nuevo@prueba.test>ana@prueba.test', m + ': si después escribe otro correo, se parte del que el login ya tiene'); }
    const listo = w => w.bien && !w.err && w.lista && w.lista[0].email === N && w.lista[0].prevEmails.join() === A, NO = x => ({ ok: false, error: x });
    let n1 = 0, w = await caso(f, N, 'tarde', '2', { perfil: () => de('U1', N) }); ok(listo(w) && w.login.length === 1 && w.preguntas.join() === N, m + ': el login no contestó pero el correo ya es de esa persona, se da por aceptado y sigue');
    for (const x of ['no_user', 'forbidden', 'email_taken']) { w = await caso(f, N, NO(x), '2', { perfil: () => de('U1', N) }); ok(listo(w), m + ': al volver a abrir y repetir (' + x + '), si ya es de esa persona se da por aceptado'); }
    w = await caso(f, N, ['tarde', NO('x')], '2', { veces: 2, perfil: () => (++n1 > 1 ? de('U1', N) : 'tarde') }); ok(listo(w) && w.login.length === 1, m + ': tras un corte, al tocar otra vez primero se pregunta y no se pide el cambio de nuevo');
    for (const x of ['no_user', 'forbidden']) for (const p of ['tarde', NO('no_user'), de('U2', N), de('U1', A)]) { w = await caso(f, N, ['tarde', NO(x)], '2', { veces: 2, perfil: () => p }); ok(!w.bien && !w.lista && DUDA.test(w.err) && !/administrador|No se guardó/.test(w.err), m + ': tras un corte y ' + x + ', si no consta que sea de esa persona sigue la duda'); }
    w = await caso(f, N, NO('forbidden'), '2', { perfil: () => 'tarde' }); ok(DUDA.test(w.err) && !w.lista, m + ': si el login no contesta de quién es, tampoco afirma que no se guardó');
    n1 = 0; w = await caso(f, N, ['tarde', { ok: true }], '2', { veces: 2, luego: A, perfil: c => c === N ? (++n1 % 2 ? 'tarde' : de('U1', N)) : NO('no_user') }); ok(w.bien && w.login.join() === [A + '>' + N, N + '>' + A].join(), m + ': tras un corte, volver al correo de antes parte del que el login ya tiene');
    w = await caso(f, N, { ok: true }, '2', { sesion: 'jefa@prueba.test', perfil: c => c === A ? de('U9', A) : de('U1', N) }); ok(listo(w) && w.preguntas[0] === A, m + ': si la sesión es de otra persona, se compara con el dueño de ese correo');
    w = await caso(f, N, 'tarde', '2', { sesion: 'jefa@prueba.test', perfil: c => c === A ? de('U9', A) : de('U1', N) }); ok(!w.lista && DUDA.test(w.err), m + ': y si el nuevo no es de esa persona, no se da por aceptado');
    ok(v.lista && v.lista.length === 3, m + ': se guarda sobre la lista de ahora, no la de antes de esperar');
  }
  const v = await caso('saveContact', 'ana@prueba.test', { ok: false, error: 'forbidden' }, '2');
  ok(v.bien && !v.login.length && v.lista && v.lista[0].phone === '2', 'Datos de contacto: solo el teléfono se guarda sin pedirle nada al login');
  const n = await caso('saveContact', 'ana@prueba.test', null, '2', { guarda: [false] }); ok(!n.bien && /No se guardó/.test(n.err), 'Datos de contacto: si el teléfono no se guardó, lo dice');
  for (const r of ['forbidden', 'no_user']) { const x = await caso('guardar', N, { ok: false, error: 'forbidden' }, '2', { perfil: () => ({ ok: false, error: r }) }); ok(/administrador/.test(x.err), 'sin permiso y sin corte: lo cambia un administrador, aunque el login no dé el perfil de otra persona (' + r + ')'); }
  { const mio = await caso('guardar', A, null), otra = await caso('guardar', A, null, '2', { sesion: 'jefa@prueba.test' }), tec = await caso('guardar', A, null, '2', { rol: 'supervisor' });
    ok(/Face ID/.test(mio.aviso(A, N)) && !mio.aviso(A, ' ANA@prueba.test') && !mio.aviso(A, ''), 'antes de guardar su propio correo avisa de Face ID, y solo si lo cambió');
    ok(!otra.aviso(A, N) && !tec.aviso(A, N), 'el aviso no sale para el correo de otra persona ni para quien no puede cambiarlo');
    ok((src.match(/\{epiAvisoCorreo\(login\.current\.aceptado\|\|(em,nuevo|vendor\.email,email)\)&&/g) || []).length === 2, 'el aviso está en las dos pantallas'); }
  /* Recargó con el correo ya aceptado por el login: la sesión trae el nuevo y falta la lista. */
  for (const [f, m] of [['guardar', 'Correos sin recibir'], ['saveContact', 'Datos de contacto']]) {
    const nuevoYa = { sesion: N, mia: 1, perfil: () => ({ ok: false, error: 'no_user' }) };
    let w = await caso(f, N, { ok: false, error: 'no_user' }, '2', nuevoYa); ok(w.bien && !w.err && !w.login.length && w.lista[0].email === N && w.lista[0].prevEmails.join() === A, m + ': al recargar y repetir, si la sesión ya trae el correo nuevo solo guarda la lista');
    w = await caso(f, N, { ok: false, error: 'no_user' }, '2', Object.assign({}, nuevoYa, { mia: 2 })); ok(!w.bien && !w.lista, m + ': si la ficha abierta es de otra persona, no');
    w = await caso(f, N, { ok: false, error: 'email_taken' }, '2', { sesion: N, mia: 1, perfil: c => c === A ? de('U9', A) : de('U1', N) }); ok(!w.bien && !w.lista, m + ': si el correo de antes es de otra cuenta, no');
    w = await caso(f, N, null, '2', { sinLogin: true }); ok(/Recarga Epi/.test(w.err) && !w.bien && !w.lista && w.campo === N && w.espera === false, m + ': sin el servicio de acceso lo dice, no borra lo escrito y el botón queda libre');
    w = await caso(f, N, { ok: true }, '2', { guarda: [new Error('x')] }); ok(/Algo falló/.test(w.err) && !w.bien && w.espera === false, m + ': si algo se rompe al guardar, lo dice y el botón queda libre');
  }
  /* Usuarios › Editar el correo de una ficha */
  const EDITA = corta(src.slice(src.indexOf('function VendorsCfg(')), /^  async function confirmaCorreo\(/m, '\n  }\n');
  const edita = async (nuevo, login, perfil, guarda) => { const v = { err: '', lista: null, login: [], cerro: false, espera: null }, L = [{ id: 1, email: A }, { id: 2, email: 'eva@prueba.test' }];
    const cx = vm.createContext({ Promise, setTimeout: () => 0, VENDORS_SAFE: true, vendors: L, listaV: { current: L }, login: { current: { aceptado: '', duda: null } }, editId: 1, editVal: nuevo, edVa: false, setEdErr: x => { v.err = x; }, setEdVa: x => { v.espera = x; }, cierraEdit() { v.cerro = true; },
      onSave: async x => { v.lista = x; return guarda !== false; }, window: { SASesion: { perfilRapido: () => ({ user_id: 'J', email: 'jefa@prueba.test' }) }, SAAuth: { setEmail: async (a, b) => { v.login.push(a + '>' + b); return login; }, profile: async m => perfil(m) } } });
    vm.runInContext(AYUDA + EDITA + '\nthis.f = confirmaCorreo;', cx); await cx.f(); return v; };
  { const no = () => ({ ok: false, error: 'no_user' }), suyo = m => m === A ? de('U1', A) : no();
    let w = await edita(N, { ok: true }, suyo); ok(w.cerro && w.login.join() === A + '>' + N && w.lista[0].email === N && w.lista[0].prevEmails.join() === A, 'Usuarios: el correo pasa por el login y guarda el anterior');
    w = await edita(N, { ok: false, error: 'email_taken' }, suyo); ok(/en uso/.test(w.err) && !w.lista && !w.cerro && w.espera === false, 'Usuarios: si el login dice que no, se ve el motivo y no se guarda');
    w = await edita(N, { ok: false, error: 'no_user' }, no); ok(w.cerro && w.lista[0].email === N, 'Usuarios: quien no tiene cuenta en el login solo cambia en la lista');
    w = await edita('eva@prueba.test', { ok: true }, suyo); ok(/en uso/.test(w.err) && !w.login.length, 'Usuarios: el correo de otra ficha no');
    w = await edita(N, { ok: true }, suyo, false); ok(/Faltó/.test(w.err) && !w.cerro, 'Usuarios: si la lista no se guardó, lo dice'); }
  /* Primer ingreso: el correo no se ofrece, y espera a que la hoja guarde */
  const PRIMERO = src.slice(src.indexOf('function OnboardModal('), src.indexOf('function Login({')), HACE = corta(PRIMERO, /^  (async )?function commit\(/m, '\n  }\n');
  ok(!/setEmail\(/.test(PRIMERO), 'primer ingreso: no se puede escribir otro correo');
  for (const guarda of [true, false]) { const v = { err: '', cerro: false }, m = {}; const cx = vm.createContext({ allVendors: [{ id: 1, email: A, notifEmail: 'antes@prueba.test' }, { id: 2 }], vendor: { id: 1, email: A }, email: A, pass: 'clave-1', enviando: false, setEnviando: x => { v.espera = x; }, setErr: x => { v.err = x; }, onClose() { v.cerro = true; }, onSvV: async l => { v.lista = l; return guarda; }, localStorage: { setItem: (k, x) => { m[k] = x; } } });
    vm.runInContext(AYUDA + HACE + '\nthis.f = commit;', cx); await cx.f(); const f = v.lista[0];
    ok(f.email === A && f.notifEmail === A && f.password === 'clave-1' && f.prevEmails.join() === 'antes@prueba.test' && v.cerro === guarda && !!v.err === !guarda && Object.keys(m).length === (guarda ? 1 : 0) && v.espera === false, 'primer ingreso: ' + (guarda ? 'guardado, se cierra' : 'si no se guardó lo dice y sigue abierto')); }
  const svV = corta(src, /^function v_quedoFuera\(/m, '\n}\n') + corta(src, /^var V_FUERA/m, '\n') + corta(src, /^  async function svV\(/m, '\n  }\n');
  for (const [safe, r, bien] of [[true, undefined, true], [true, false, false], [false, undefined, false]]) { const cx = vm.createContext({ VENDORS_SAFE: safe, VENDORS_NO: '', vendors: [], alert() {}, setVendors() {}, saveConfigItem: async () => r }); vm.runInContext(svV + '\nthis.f = svV;', cx); ok(await cx.f([]) === bien, 'guardar la lista dice si quedó: ' + bien); }
  { const antes = [1], nueva = [2], v = { hoja: antes }; const cx = vm.createContext({ VENDORS_SAFE: true, VENDORS_NO: '', vendors: antes, alert: x => { v.dijo = x; }, setVendors: x => { v.hoja = typeof x === 'function' ? x(v.hoja) : x; }, saveConfigItem: async () => { cx.VENDORS_NO = 'Lo cambia un administrador.'; return false; } });
    vm.runInContext(svV + '\nthis.f = svV;', cx); ok(await cx.f(nueva) === false && v.hoja === antes && /administrador/.test(v.dijo), 'si el servidor no guarda la lista, se ve por qué y la pantalla vuelve a como estaba'); }
  { const antes = [{ id: 1, phone: '1' }], v = { hoja: antes }, r = { soloMio: true, mias: ['1'] }, cx = vm.createContext({ VENDORS_SAFE: true, VENDORS_NO: '', vendors: antes, alert: x => { v.dijo = x; }, setVendors: x => { v.hoja = typeof x === 'function' ? x(v.hoja) : x; }, saveConfigItem: async () => r });
    vm.runInContext(svV + '\nthis.f = svV;', cx); ok(await cx.f([{ id: 1, phone: '2' }]) === true && !v.dijo, 'si el servidor guardó lo que cambió, dice que quedó'); v.hoja = antes;
    ok(await cx.f([{ id: 1, phone: '1', puesto: 'x' }]) === false && v.hoja === antes && /administrador principal/.test(v.dijo), 'si el servidor dejó fuera lo que cambió, no dice guardado y la pantalla vuelve a como estaba'); }
  /* Usuarios, solicitudes y «¿Te faltan registros anteriores?»: «listo» solo si quedó, y al repetir no se duplica */
  const deComp = (comp, fn) => corta(src.slice(src.indexOf('function ' + comp + '(')), new RegExp('^  async function ' + fn + '\\(', 'm'), '\n  }\n');
  for (const bien of [true, false]) { const q = bien ? 'guardado' : 'no guardado', base = { VENDORS_NO: '', vendorDisplay: () => 'x', NOM_NUMF: {}, todayStr: () => '2026-01-01', window: { confirm: () => true }, setVa() {} }, corre = async (comp, fn, mas, arg) => { const cx = vm.createContext(Object.assign({}, base, mas)); vm.runInContext(deComp(comp, fn) + '\nthis.f = ' + fn + ';', cx); await cx.f(arg); await cx.f(arg); };
    let v = { listas: [] }; await corre('VendorsCfg', 'confirmEdit', { edVa: false, editId: 1, editFld: 'puesto', editVal: 'y', vendors: [{ id: 1 }], setEdErr: x => { v.err = x; }, setEdVa() {}, cierraEdit() { v.cerro = true; }, onSave: async () => bien }); ok(!!v.cerro === bien && !!v.err === !bien, 'Usuarios, editar, ' + q);
    v = { listas: [], n: 0 }; const cv = { alta: { id: '', va: false }, newV: { primerNombre: 'a', primerApellido: 'b', email: 'c', password: 'd' }, blankNew: 0, vendors: [], setNewV() { v.limpio = true; }, onSave: async l => { v.listas.push(l); cx2.vendors = l; return bien; } }; const cx2 = vm.createContext(Object.assign({}, base, cv)); cx2.setAlta = x => { cx2.alta = x; }; vm.runInContext(deComp('VendorsCfg', 'addVendor') + '\nthis.f = addVendor;', cx2); await cx2.f(); if (!bien) await cx2.f();
    ok(!!v.limpio === bien && !!cx2.alta.err === !bien && v.listas.every(l => l.length === 1), 'Usuarios, agregar, ' + q);
    v = { sol: 0, listas: [] }; const cx3 = vm.createContext(Object.assign({}, base, { REG_TIPOS: { proveedor: { tipo: 'externo' } }, pass: 'clave', creando: false, hecho: { current: {} }, vendors: [], regSol: [{ id: 's1' }], setNoGuardo: x => { v.err = x; }, setCreando() {}, setAbierta() { v.cerro = true; }, setPass() {}, onSvRegSol() { v.sol++; }, onSaveVendors: async l => { v.listas.push(l); cx3.vendors = l; return bien; } })); vm.runInContext(deComp('RegistroCfg', 'crearUsuario') + '\nthis.f = crearUsuario;', cx3); await cx3.f({ id: 's1', email: 'x' }); if (!bien) await cx3.f({ id: 's1', email: 'x' });
    ok(v.sol === (bien ? 1 : 0) && !!v.cerro === bien && !!v.err === !bien && v.listas.every(l => l.length === 1), 'Solicitudes, crear usuario, ' + q);
    v = {}; const vendor = { id: 1 }; await corre('LinkPrevEmail', 'link', { va: false, val: 'antes@prueba.test', already: [], vendor, allVendors: [{ id: 1 }], allReps: [{ reportadoPor: 'antes@prueba.test' }], setMsg: x => { v.msg = x; }, setVal() {}, onSvV: async () => bien }); ok(v.msg.ok === bien && !!vendor.prevEmails === bien, '¿Te faltan registros anteriores?, ' + q); }
  /* Quién es administrador principal: lo mismo que el servidor, nunca por el nombre */
  { const REGLA = src.slice(src.indexOf('function epiPrincipalMarcado('), src.indexOf('/* Resuelve la lista de correos para un tipo')), AVISA = corta(src, /^function resolveNotifRecipients\(/m, '\n}\n');
    const mira = (yo, rol) => { const cx = vm.createContext({ EPI_YO: yo, epiFichaMia: id => id === 1, window: { SASesion: { perfilRapido: () => (rol ? { apps: { epi: rol } } : null) } }, notifPrefFor: () => ({ adminPrincipal: 1 }), supervisorEmails: () => [] }); vm.runInContext(REGLA + AVISA + '\nthis.es = isAdminPrincipalVendor; this.soy = epiSoyPrincipal; this.avisa = resolveNotifRecipients;', cx); return cx; };
    const yo = { id: 1, isAdmin: true, active: true, email: A }, otro = { id: 2, isAdmin: true, active: true, email: N, name: ['Juan', 'Ovalle'].join(' ') }, marcado = Object.assign({}, otro, { adminPrincipal: true });
    let c = mira({ principal: true, ficha: '1' }, ''); ok(c.es(yo) && !c.es(otro) && c.es(marcado) && c.soy(null), 'principal: lo dice el servidor');
    c = mira({ principal: false, ficha: '1' }, 'admin_principal'); ok(!c.es(yo) && !c.soy(yo), 'principal: si el servidor dice que no, es que no');
    c = mira(null, 'admin_principal'); ok(c.es(yo) && !c.es(otro), 'principal: mientras el servidor no contesta, por el papel de la sesión');
    c = mira(null, 'admin_secundario'); ok(!c.es(yo) && !c.es(otro) && c.es(marcado) && !c.soy(null), 'principal: por el nombre, nunca; por la marca de la ficha, sí');
    ok(c.avisa('x', [yo, otro], []).length === 2 && c.avisa('x', [yo, marcado], []).join() === N, 'los avisos del principal llegan aunque nadie esté marcado'); }
  ok(/onClick=\{function\(\)\{setMode\("ask"\);\}\} disabled=\{enviando\}/.test(src), 'Correos sin recibir: «Atrás» espera mientras se envía');
  process.exit(fallo);
})();
