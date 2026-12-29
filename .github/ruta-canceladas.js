/* El correo automático de la ruta (notificarDia_, apps-script/Código.js) deja fuera los trabajos cancelados y no les cambia
   el estado, igual que el correo que se manda desde la app (enviarRuta, app.jsx). Con dobles y sin red: corre las dos
   funciones de verdad con las mismas filas y compara a quién le sale, qué paradas lleva y cómo quedan las filas.
   node .github/ruta-canceladas.js [carpeta] */
process.env.TZ = 'America/Guatemala';   // la zona del Apps Script (appsscript.json)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { mundo, RAIZ } = require('./permisos-equipo.js');
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
process.exitCode = 1;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), copia = x => JSON.parse(JSON.stringify(x)), F = '2027-01-04', T = '@prueba.test';
const EQUIPO = ['ana', 'eva', 'leo'].map(n => ({ id: n, email: n + T, name: n, active: true }));
const fila = (id, quien, mas) => Object.assign({ id, fecha: F, propiedad: 'Casa ' + id, vendorEmail: quien + T, tipo: 'Limpieza', habitaciones: 1, orden: 1, estado: 'tentativa' }, mas);
const baja = { estado: 'cancelada', estadoPrev: 'confirmada', notificadoEn: '2027-01-01', canceladaPor: 'administrador', cancelPaga: true, cancelMonto: 10 };

/* Lo que hace el servidor: los correos (con la plantilla ya armada) y las filas que guarda. */
const w = mundo();
function servidor(filas, tipo, solo, enHoja) {
  const correos = []; let guardadas = null;
  Object.assign(w.cx, { getConfig: () => copia({ codigos: {}, schedules: enHoja || filas }), bitLog_() {}, schedGuardar_: l => { guardadas = copia(l); },
    notify: p => { const m = w.cx.buildEmailByType_(p.type, p.data); correos.push({ a: p.to[0], tipo: p.type, total: p.data.total, paradas: p.data.paradas.map(x => x.propiedad), todo: p.data.limpiezas + m.html + m.text }); } });
  const n = w.cx.notificarDia_(copia(filas), copia(EQUIPO), F, tipo, solo);
  return { n, correos, filas: guardadas || copia(enHoja || filas) };
}
/* Lo que hace la app: su propia función, sacada de app.jsx. */
const jsx = fs.readFileSync(path.join(RAIZ, 'app.jsx'), 'utf8'), a = jsx.indexOf('function enviarRuta('), b = jsx.indexOf('/* El botón de siempre', a);
if (a < 0 || b < 0) throw new Error('app.jsx cambió: no encuentro enviarRuta');
function app(filas, solo) {
  const correos = [], nada = () => {}, cx = vm.createContext({ schedules: copia(filas), tecs: copia(EQUIPO), hoy: 'hoy', SCHED: w.cx.SCHED, codigos: {}, codigoVigente: () => '', vendorDisplay: v => v.name, fmtDate: f => f, schedDiaNombre: () => '',
    aviso: nada, bitacora: nada, setTocados: nada, setTecCambio: nada, notifyTemplate: (to, tipo, d) => correos.push({ a: to[0], total: d.total, paradas: d.paradas.map(x => x.propiedad) }) });
  vm.runInContext(jsx.slice(a, b), cx);
  const r = cx.enviarRuta(F, { soloEmails: solo, auto: true });
  return { n: r ? r.tecnicos : 0, correos: copia(correos), filas: r ? copia(r.lista) : copia(filas) };
}
const corto = c => c.map(x => [x.a, x.total, x.paradas]), estados = l => l.map(s => [s.id, s.estado, !!s.notificadoEn]);

const FILAS = [fila('A1', 'ana'), fila('A2', 'ana', Object.assign({ orden: 2 }, baja)), fila('A3', 'ana', { orden: 3, estado: 'cancelada', canceladaPor: 'sistema' }), fila('E1', 'eva', baja),
  fila('L1', 'leo', { estado: 'confirmada', notificadoEn: '2027-01-01' }), fila('L2', 'leo', { fecha: '2027-01-05' })];
for (const [tipo, solo] of [['programacion'], ['programacionAnticipada', EQUIPO.map(v => v.email)], ['programacionCambio']]) {
  const s = servidor(FILAS, tipo, solo), p = app(FILAS, solo), de = id => s.filas.find(x => x.id === id);
  ok(igual(corto(s.correos), [['ana' + T, '1', ['Casa A1']], ['leo' + T, '1', ['Casa L1']]]) && s.correos.every(c => c.tipo === tipo), tipo + ': cada quien recibe solo lo que sigue en pie → ' + JSON.stringify(corto(s.correos)));
  ok(!/Casa (A2|A3|E1)/.test(s.correos.map(c => c.todo).join('')), tipo + ': ni la lista ni la plantilla nombran un trabajo cancelado');
  ok(s.n === 2 && !s.correos.some(c => c.a === 'eva' + T), tipo + ': a quien solo le quedan cancelados no le sale la ruta y no se cuenta');
  ok(FILAS.filter(x => x.estado === 'cancelada').every(x => igual(de(x.id), x)), tipo + ': lo cancelado queda exactamente igual, con quién lo canceló y su pago');
  ok(de('A1').estado === 'confirmada' && !!de('A1').notificadoEn && de('L2').estado === 'tentativa', tipo + ': lo enviado queda confirmado y otro día no se toca');
  ok(igual(corto(s.correos), corto(p.correos)) && igual(estados(s.filas), estados(p.filas)) && s.n === p.n, tipo + ': los mismos correos y las mismas filas que desde la app');
}
/* Solo cancelados en todo el día: ni un correo, ni una fila distinta */
const solas = [fila('E1', 'eva', baja), fila('E2', 'eva', { estado: 'cancelada' })], v = servidor(solas, 'programacion');
ok(v.n === 0 && !v.correos.length && igual(v.filas, solas) && igual(app(solas).correos, []), 'un día con todo cancelado: no sale nada y nada cambia');
/* Las 6 am mandan solo lo nuevo, y en la hoja esa persona tiene uno cancelado */
const c = servidor([fila('A9', 'ana')], 'programacionCambio', undefined, [fila('A2', 'ana', baja), fila('A9', 'ana')]);
ok(c.n === 1 && igual(estados(c.filas), [['A2', 'cancelada', true], ['A9', 'confirmada', true]]), 'un trabajo nuevo de la mañana no vuelve a confirmar el que tenía cancelado');
/* Volver a mandar no lo revive */
ok(servidor(servidor(FILAS, 'programacion').filas, 'programacion').filas.filter(x => x.estado === 'cancelada').length === 3, 'mandar la ruta dos veces tampoco lo cambia');

console.log(bien + ' bien'); process.exitCode = fallo;
