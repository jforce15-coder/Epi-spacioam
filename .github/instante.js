/* Epi instantáneo (dic-2026), con dobles y sin red. Corre las piezas de app.jsx tal cual y revisa:
   1. Subida adelantada: sube solo fotos de espacios, cada una una vez; nunca uniforme, daños, inventario ni factura; si una
      falla, al enviar se sube como siempre; el nombre no calza con recoverPhotos; el reporte sale sin base64.
   2. Ruta de la última vez: guarda solo hora, propiedad y si es profunda; vale el mismo día; un administrador no la guarda.
   Uso: node .github/instante.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const t = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'app.jsx'), 'utf8');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const trozo = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); if (i < 0 || j < 0) throw new Error('no encuentro «' + a + '» en app.jsx'); return t.slice(i, j); };
const mem = {};
const ls = new Proxy({ getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } }, { ownKeys: () => Object.keys(mem), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
const subidas = []; let falla = false, rol = 'vendor';
const cx = vm.createContext({ console, Map, Promise, JSON, Object, Math, Date, String, Array, IS_CLAUDE_SANDBOX: false, navigator: { onLine: true }, localStorage: ls,
  apiCall: (a, p) => { subidas.push(p); return falla ? Promise.reject(new Error('sin señal')) : Promise.resolve({ url: 'https://drive/' + subidas.length }); },
  window: { SASesion: { leer: () => 'x' } }, SCHED: { hoyGT: () => '2026-01-10', HORA_INI: '11:00', esProfunda: (x) => /profunda/i.test(x) },
  emailKey: (x) => String(x || '').toLowerCase(), vendorEmailSet: (v) => [v.email], horaOk: (h, f) => h || f });
vm.runInContext(trozo('var SUBIDA_CAMPOS', '/* Segundo y medio de calma'), cx);
vm.runInContext(trozo('async function uploadMedia', 'async function processMedia'), cx);
vm.runInContext(trozo('var RutaCopia', '/* ═══ ROOT */'), cx);
const f = (x) => 'data:image/jpeg;base64,' + x.repeat(50), espera = () => new Promise((r) => setTimeout(r, 20));
(async () => {
  const form = { propiedad: 'Casa 1', fecha: '2026-01-10', fotosHabitaciones: [f('a'), null], fotosBanos: [{ ducha: f('b'), inodoro: f('c') }], fotosCafetera: f('d'),
    fotoUniforme: f('u'), factura: { data: f('x') }, danios: [{ fotos: [f('y')] }], inventario: [{ foto: f('z') }] };
  cx.SubidaAdelantada.pedir(form); cx.SubidaAdelantada.pedir(form); await espera(); cx.SubidaAdelantada.pedir(form); await espera();
  ok(subidas.length === 4, 'cada foto de espacio sube una sola vez (' + subidas.length + ' de 4)');
  ok(!subidas.some((s) => 'uxyz'.includes(s.b64.slice(-1))), 'uniforme, factura, daños e inventario no se adelantan');
  ok(!subidas.some((s) => /^(.+)-(\d{13,})-?(\d*)\.\w+$/i.test(s.name)), 'el nombre no se confunde con el de otro reporte (recoverPhotos)');
  const r = cx.SubidaAdelantada.aplicar(form);
  ok(/^https/.test(r.fotosHabitaciones[0]) && /^https/.test(r.fotosBanos[0].inodoro) && r.fotoUniforme === form.fotoUniforme && form.fotosCafetera === f('d'), 'el reporte lleva los enlaces y el formulario no cambia');
  const n = subidas.length; ok(/^https/.test(await cx.uploadMedia(f('a'), 'x.jpg')) && subidas.length === n, 'al enviar no se sube otra vez');
  falla = true; cx.SubidaAdelantada.pedir({ fotosTv: f('t') }); await espera(); falla = false;
  ok(cx.SubidaAdelantada.aplicar({ fotosTv: f('t') }).fotosTv === f('t') && /^https/.test(await cx.uploadMedia(f('t'), 'y.jpg')), 'si la adelantada falla, sube al enviar');
  ok((t.match(/apiCall\("saveReport",\{data:sinBase64\(/g) || []).length === 2 && !/apiCall\("saveReport",\{data:(stub|final)\}/.test(t), 'el reporte se guarda siempre sin base64');
  const v = { email: 'a@b.c' }, ruta = [{ fecha: '2026-01-10', hora: '12:00', propiedad: 'Casa 1', tipo: 'Limpieza', codigoAcceso: 'SECRETO', notas: 'SECRETO', tarifa: 'SECRETO' }, { fecha: '2026-01-11', propiedad: 'Otro día' }];
  mem.sam_sess = JSON.stringify({ role: rol, vendor: v }); mem['sa_foto:epi:1:otra@b.c'] = '{}';
  cx.RutaCopia.guardar(v, ruta); const c = cx.RutaCopia.leer();
  ok(c && c.ruta.length === 1 && Object.keys(c.ruta[0]).sort().join() === 'hora,profunda,propiedad', 'la copia guarda solo hora, propiedad y si es profunda, de hoy');
  ok(!('sa_foto:epi:1:otra@b.c' in mem), 'la copia de otra persona se borra');
  cx.SCHED.hoyGT = () => '2026-01-11'; ok(!cx.RutaCopia.leer(), 'al día siguiente ya no vale');
  mem.sam_sess = JSON.stringify({ role: 'admin', vendor: v }); cx.RutaCopia.guardar(v, ruta); ok(!Object.keys(mem).some((k) => k.startsWith('sa_foto')), 'un administrador no guarda copia');
  process.exit(fallo);
})().catch((e) => { console.log('::error::' + e.message); process.exit(1); });
