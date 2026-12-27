/* Cambiar el correo en Epi (app.jsx), con dobles y sin red: corre las dos funciones que lo cambian tal cual («Correos sin
   recibir» y «Datos de contacto») y revisa que esperen al login y que, si dice que no, se vea el motivo y no se guarde nada.
   node .github/correo-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'app.jsx'), 'utf8');
const corta = (s, marca, fin) => { const i = s.search(marca); return i < 0 ? '' : s.slice(i, s.indexOf(fin, i) + fin.length); };
const AYUDA = corta(src, /^async function epiCambiarCorreo\(/m, '\n}\n');
const TEXTOS = (src.match(/^var EPI_(SIN|FALTA)_LISTA=.*$/gm) || []).join('\n') + '\n';
const GUARDAR = corta(src.slice(src.indexOf('function BounceGate(')), /^  (async )?function guardar\(/m, '\n  }\n');
const CUENTA = src.slice(src.indexOf('function VendorAccount('));
const CONTACTO = corta(CUENTA, /^  function saMirror\(/m, '\n') + corta(CUENTA, /^  (async )?function saveContact\(/m, '\n  }\n');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
process.on('unhandledRejection', () => {});   // un rechazo que nadie espera se cuenta en el caso, no tumba la prueba
async function caso(donde, nuevo, resp, tel, o = {}) {
  const v = { err: '', bien: false, lista: null, login: [], campo: nuevo }, guarda = (o.guarda || []).slice();
  const vendor = { id: 1, email: 'ana@prueba.test', phone: '1' }, ANTES = [{ id: 1, email: 'ana@prueba.test' }, { id: 2, email: 'eva@prueba.test' }];
  const lista = { current: ANTES };
  const cx = vm.createContext({ vendor, allVendors: ANTES, lista, em: 'ana@prueba.test', fallos: 2, nuevo, email: nuevo, phone: tel || '1', enviando: false, setEnviando() {}, aceptado: { current: '' }, VENDORS_SAFE: !o.sinLista, Promise, setTimeout: (f, ms) => { if (ms === 30000 && resp === 'tarde') f(); }, setNuevo: x => { v.campo = x; }, setEmail: x => { v.campo = x; }, setCampo: x => { cx.nuevo = cx.email = x; }, localStorage: { setItem() {} },
    setErr: x => { v.err = x; }, setMode: x => { v.bien = x === 'done'; }, setCtMsg: x => { v.err = x && !x.ok ? x.t : ''; v.bien = !!(x && x.ok); }, onSvV: async x => { v.lista = x; return guarda.length ? guarda.shift() : true; } });
  cx.window = { SAAuth: { setEmail: async (a, b) => { v.login.push(a + '>' + b); lista.current = ANTES.concat({ id: 3, email: 'luz@prueba.test' }); if (resp instanceof Error) throw resp; return resp === 'tarde' ? new Promise(() => {}) : resp; } } };
  vm.runInContext(TEXTOS + AYUDA + (donde === 'guardar' ? GUARDAR : CONTACTO) + '\nthis.f = ' + donde + ';', cx);
  for (let i = 0; i < (o.veces || 1); i++) { if (i && o.luego) cx.setCampo(o.luego); await cx.f(); await new Promise(r => setImmediate(r)); } v.vendor = vendor; return v;
}
(async () => {
  for (const [f, m] of [['guardar', 'Correos sin recibir'], ['saveContact', 'Datos de contacto']]) {
    for (const [r, txt, q] of [[{ ok: false, error: 'forbidden' }, /administrador/, 'lo cambia un administrador'], [{ ok: false, error: 'email_taken' }, /en uso/, 'ya está en uso'], [{ ok: false, error: 'x' }, /No se pudo/, 'otro error'], [new Error('red'), /No se pudo/, 'sin conexión'], ['tarde', /Tardó demasiado/, 'no contestó en 30 segundos']]) {
      const v = await caso(f, 'nuevo@prueba.test', r, '2'); ok(txt.test(v.err) && !v.bien && !v.lista && v.vendor.email === 'ana@prueba.test' && v.vendor.phone === '1' && v.campo === (f === 'guardar' ? '' : 'ana@prueba.test'), m + ': el login dijo que no (' + q + '), se ve el motivo, el campo vuelve a como estaba y no se guarda nada');
    }
    let v = await caso(f, 'nuevo@prueba.test', { ok: true });
    ok(v.bien && !v.err && v.lista && v.lista[0].email === 'nuevo@prueba.test' && v.lista[0].prevEmails.join() === 'ana@prueba.test' && v.vendor.email === 'nuevo@prueba.test' && v.login.join() === 'ana@prueba.test>nuevo@prueba.test', m + ': el login aceptó, queda el nuevo y se conserva el anterior');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { sinLista: true }); ok(/todavía no carga/.test(v.err) && !v.bien && !v.lista && !v.login.length, m + ': sin la lista del equipo cargada, no se le pide nada al login');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false] }); ok(/ya cambió, pero faltó/.test(v.err) && !v.bien && v.vendor.email === 'ana@prueba.test', m + ': el login aceptó y la lista no se guardó, lo dice y no dice listo');
    v = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false, true], veces: 2 }); ok(v.bien && v.login.length === 1 && v.lista[0].prevEmails.join() === 'ana@prueba.test', m + ': al tocar otra vez se guarda la lista sin pedir el correo de nuevo');
    { const w = await caso(f, 'nuevo@prueba.test', { ok: true }, '2', { guarda: [false, true], veces: 2, luego: 'ana@prueba.test' }); ok(w.login.join() === 'ana@prueba.test>nuevo@prueba.test,nuevo@prueba.test>ana@prueba.test', m + ': si después escribe otro correo, se parte del que el login ya tiene'); }
    ok(v.lista && v.lista.length === 3, m + ': se guarda sobre la lista de ahora, no la de antes de esperar');
  }
  const v = await caso('saveContact', 'ana@prueba.test', { ok: false, error: 'forbidden' }, '2');
  ok(v.bien && !v.login.length && v.lista && v.lista[0].phone === '2', 'Datos de contacto: solo el teléfono se guarda sin pedirle nada al login');
  const n = await caso('saveContact', 'ana@prueba.test', null, '2', { guarda: [false] }); ok(!n.bien && /No se guardó/.test(n.err), 'Datos de contacto: si el teléfono no se guardó, lo dice');
  const svV = corta(src, /^  async function svV\(/m, '\n  }\n');
  for (const [safe, r, bien] of [[true, undefined, true], [true, false, false], [false, undefined, false]]) { const cx = vm.createContext({ VENDORS_SAFE: safe, alert() {}, setVendors() {}, saveConfigItem: async () => r }); vm.runInContext(svV + '\nthis.f = svV;', cx); ok(await cx.f([]) === bien, 'guardar la lista dice si quedó: ' + bien); }
  process.exit(fallo);
})();
