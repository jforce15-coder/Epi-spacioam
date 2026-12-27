/* Cambiar el correo en Epi (app.jsx), con dobles y sin red: corre las dos funciones que lo cambian tal cual («Correos sin
   recibir» y «Datos de contacto») y revisa que esperen al login y que, si dice que no, se vea el motivo y no se guarde nada.
   node .github/correo-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'app.jsx'), 'utf8');
const corta = (s, marca, fin) => { const i = s.search(marca); return i < 0 ? '' : s.slice(i, s.indexOf(fin, i) + fin.length); };
const AYUDA = corta(src, /^async function epiCambiarCorreo\(/m, '\n}\n');
const GUARDAR = corta(src.slice(src.indexOf('function BounceGate(')), /^  (async )?function guardar\(/m, '\n  }\n');
const CUENTA = src.slice(src.indexOf('function VendorAccount('));
const CONTACTO = corta(CUENTA, /^  function saMirror\(/m, '\n') + corta(CUENTA, /^  (async )?function saveContact\(/m, '\n  }\n');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
process.on('unhandledRejection', () => {});   // un rechazo que nadie espera se cuenta en el caso, no tumba la prueba
async function caso(donde, nuevo, resp, tel) {
  const v = { err: '', bien: false, lista: null, login: [] };
  const vendor = { id: 1, email: 'ana@prueba.test', phone: '1' }, ANTES = [{ id: 1, email: 'ana@prueba.test' }, { id: 2, email: 'eva@prueba.test' }];
  const lista = { current: ANTES };
  const cx = vm.createContext({ vendor, allVendors: ANTES, lista, em: 'ana@prueba.test', fallos: 2, nuevo, email: nuevo, phone: tel || '1', enviando: false, setEnviando() {}, setTimeout() {}, localStorage: { setItem() {} },
    setErr: x => { v.err = x; }, setMode: x => { v.bien = x === 'done'; }, setCtMsg: x => { v.err = x && !x.ok ? x.t : ''; v.bien = !!(x && x.ok); }, onSvV: x => { v.lista = x; } });
  cx.window = { SAAuth: { setEmail: async (a, b) => { v.login.push(a + '>' + b); lista.current = ANTES.concat({ id: 3, email: 'luz@prueba.test' }); if (resp instanceof Error) throw resp; return resp; } } };
  vm.runInContext(AYUDA + (donde === 'guardar' ? GUARDAR : CONTACTO) + '\nthis.f = ' + donde + ';', cx);
  await cx.f(); await new Promise(r => setImmediate(r)); v.vendor = vendor; return v;
}
(async () => {
  for (const [f, m] of [['guardar', 'Correos sin recibir'], ['saveContact', 'Datos de contacto']]) {
    for (const [r, txt, q] of [[{ ok: false, error: 'forbidden' }, /administrador/, 'lo cambia un administrador'], [{ ok: false, error: 'email_taken' }, /en uso/, 'ya está en uso'], [{ ok: false, error: 'x' }, /No se pudo/, 'otro error'], [new Error('red'), /No se pudo/, 'sin conexión']]) {
      const v = await caso(f, 'nuevo@prueba.test', r, '2'); ok(txt.test(v.err) && !v.bien && !v.lista && v.vendor.email === 'ana@prueba.test' && v.vendor.phone === '1', m + ': el login dijo que no (' + q + '), se ve el motivo y no se guarda nada');
    }
    let v = await caso(f, 'nuevo@prueba.test', { ok: true });
    ok(v.bien && !v.err && v.lista && v.lista[0].email === 'nuevo@prueba.test' && v.lista[0].prevEmails.join() === 'ana@prueba.test' && v.vendor.email === 'nuevo@prueba.test' && v.login.join() === 'ana@prueba.test>nuevo@prueba.test', m + ': el login aceptó, queda el nuevo y se conserva el anterior');
    ok(v.lista && v.lista.length === 3, m + ': se guarda sobre la lista de ahora, no la de antes de esperar');
  }
  const v = await caso('saveContact', 'ana@prueba.test', { ok: false, error: 'forbidden' }, '2');
  ok(v.bien && !v.login.length && v.lista && v.lista[0].phone === '2', 'Datos de contacto: solo el teléfono se guarda sin pedirle nada al login');
  process.exit(fallo);
})();
