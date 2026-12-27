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
process.on('unhandledRejection', () => {});   // un rechazo que nadie espera se cuenta en el caso, no tumba la prueba
async function caso(donde, nuevo, resp, tel, o = {}) {
  const v = { err: '', bien: false, lista: null, login: [], campo: nuevo, preguntas: [] }, guarda = (o.guarda || []).slice();
  const vendor = { id: 1, email: 'ana@prueba.test', phone: '1' }, ANTES = [{ id: 1, email: 'ana@prueba.test' }, { id: 2, email: 'eva@prueba.test' }];
  const lista = { current: ANTES };
  const cx = vm.createContext({ vendor, allVendors: ANTES, lista, em: 'ana@prueba.test', fallos: 2, nuevo, email: nuevo, phone: tel || '1', enviando: false, setEnviando() {}, login: { current: { aceptado: '', duda: null } }, VENDORS_SAFE: !o.sinLista, Promise, setTimeout: (f, ms) => { if (ms === 30000 && v.colgado) f(); if (ms === 15000 && v.mudo) f(); }, setNuevo: x => { v.campo = x; }, setEmail: x => { v.campo = x; }, setCampo: x => { cx.nuevo = cx.email = x; }, localStorage: { setItem() {} },
    setErr: x => { v.err = x; }, setMode: x => { v.bien = x === 'done'; }, setCtMsg: x => { v.err = x && !x.ok ? x.t : ''; v.bien = !!(x && x.ok); }, onSvV: async x => { v.lista = x; return guarda.length ? guarda.shift() : true; } });
  cx.window = { SAAuth: { setEmail: async (a, b) => { v.login.push(a + '>' + b); lista.current = ANTES.concat({ id: 3, email: 'luz@prueba.test' }); const x = Array.isArray(resp) ? resp.shift() : resp; v.colgado = x === 'tarde'; if (x instanceof Error) throw x; return x === 'tarde' ? new Promise(() => {}) : x; },
    profile: async m => { v.preguntas.push(m); const x = o.perfil ? o.perfil(m, v.login.length) : { ok: false, error: 'no_user' }; v.mudo = x === 'tarde'; return v.mudo ? new Promise(() => {}) : x; } }, SASesion: { perfilRapido: () => ({ user_id: 'U1', email: o.sesion || 'ana@prueba.test', apps: { epi: o.rol || 'admin_principal' } }) } };
  vm.runInContext(AYUDA + (donde === 'guardar' ? GUARDAR : CONTACTO) + '\nthis.f = ' + donde + '; this.aviso = epiAvisoCorreo;', cx); v.aviso = cx.aviso;
  for (let i = 0; i < (o.veces || 1); i++) { if (i && o.luego) cx.setCampo(o.luego); await cx.f(); await new Promise(r => setImmediate(r)); } v.vendor = vendor; return v;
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
  const svV = corta(src, /^  async function svV\(/m, '\n  }\n');
  for (const [safe, r, bien] of [[true, undefined, true], [true, false, false], [false, undefined, false]]) { const cx = vm.createContext({ VENDORS_SAFE: safe, alert() {}, setVendors() {}, saveConfigItem: async () => r }); vm.runInContext(svV + '\nthis.f = svV;', cx); ok(await cx.f([]) === bien, 'guardar la lista dice si quedó: ' + bien); }
  ok(/onClick=\{function\(\)\{setMode\("ask"\);\}\} disabled=\{enviando\}/.test(src), 'Correos sin recibir: «Atrás» espera mientras se envía');
  process.exit(fallo);
})();
