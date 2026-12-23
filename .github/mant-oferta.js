/* Mantenimiento en día de salida y oferta con reloj (Epi como Oscar, paso 1 · T2 a T6; 23-dic-2026), con dobles.
   Uso: node .github/mant-oferta.js apps-script */
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || 'apps-script';
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(dir, 'mantoferta.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(dir, 'pushepi.js'), 'utf8'), ctx);
const c = vm.runInContext('({mantPlanear_, mantOfrecer_, mantResponder_, mantTecnicos_, mantEspecialidad_, mantCargas_, mantVistaTecnico_, pushEpiAlias_, pushEpiCuerpo_})', ctx);
let fallo = 0;
const t = (n, ok, info) => { console.log((ok ? '✓ ' : '::error::') + n); if (!ok) { fallo = 1; if (info !== undefined) console.log('  dio ' + JSON.stringify(info)); } };
const J = x => JSON.parse(JSON.stringify(x));

const hoy = '2026-12-23';
const dano = (id, prop, fecha, desc, extra) => Object.assign({ id, categoria: 'Reporte de Daños', propiedad: prop, fecha, descripcion: desc, danios: [{ desc, fotos: ['https://drive/x' + id] }] }, extra || {});
const reservas = [
  { propiedad: 'Zona 10 - Torre A - 501', checkOut: '2026-12-25' },
  { propiedad: 'Zona 10 - Torre A - 501', checkOut: '2026-12-28' },
  { propiedad: 'Zona 10 - Torre A - 501', checkOut: '2027-01-15' },
  { propiedad: 'Zona 4 - Torre B - 302', checkOut: '2026-12-23' },
];
const reps = [
  dano('d1', 'Zona 10 - Torre A - 501', '2026-12-20', 'La puerta del baño no cierra'),
  dano('d2', 'Zona 10 - Torre A - 501', '2026-12-21', 'Foco fundido en la sala'),
  dano('d3', 'Zona 10 - Torre A - 501', '2026-12-22', 'La lavadora no centrifuga'),
  dano('d4', 'Zona 4 - Torre B - 302', '2026-12-22', 'Gotea el lavamanos'),
  dano('d5', 'Zona 10 - Torre A - 501', '2026-10-01', 'Pintura vieja'),
  dano('d6', 'Zona 10 - Torre A - 501', '2026-12-22', 'Ya resuelto', { dmgStatus: 'resuelto' }),
  dano('d7', 'Zona 10 - Torre A - 501', '2026-12-22', 'Ya programado', { mantProgramado: { fecha: '2026-12-24' } }),
  { id: 'l1', categoria: 'Limpieza', propiedad: 'Zona 10 - Torre A - 501', fecha: '2026-12-22' },
];
const plan = c.mantPlanear_({ hoy, reps, reservas, ofertas: [] });
const gen = plan.nuevas.find(o => !o.especialidad), lav = plan.nuevas.find(o => o.especialidad === 'lavadora');
t('los daños del mismo apartamento van en un solo trabajo', gen && gen.danos.map(d => d.id).join() === 'd1,d2', gen);
t('cae en la primera salida después de hoy, de 11:00 a 15:00', gen && gen.fecha === '2026-12-25' && gen.hora === '11:00' && gen.horaFin === '15:00', gen);
t('«otro día» solo ofrece salidas dentro de 7 días', gen && gen.salidas.join() === '2026-12-25,2026-12-28', gen && gen.salidas);
t('la lavadora va aparte, como especializada', lav && lav.danos[0].id === 'd3', plan.nuevas);
t('un apartamento sin salida en 7 días queda en «sin salida»', plan.sinSalida.join() === 'Zona 4 - Torre B - 302', plan.sinSalida);
t('un daño de más de 30 días no se programa solo', plan.viejos.join() === 'd5', plan.viejos);
t('lo resuelto, lo ya programado y las limpiezas no entran', !JSON.stringify(plan.nuevas).match(/"d6"|"d7"|"l1"/));
t('el detalle trae fotos del daño', gen.danos[0].fotos[0] === 'https://drive/xd1');
const plan2 = c.mantPlanear_({ hoy, reps, reservas, ofertas: J(plan.nuevas) });
t('correr dos veces no duplica', plan2.nuevas.length === 0, plan2.nuevas);
const nadie = J(gen); nadie.estado = 'cancelada'; nadie.motivo = 'nadie';
const plan3 = c.mantPlanear_({ hoy, reps, reservas, ofertas: [nadie, J(lav)] });
t('si nadie lo tomó, se arma en la salida siguiente', plan3.nuevas.length === 1 && plan3.nuevas[0].fecha === '2026-12-28', plan3.nuevas);

t('especialidad: aire', c.mantEspecialidad_('El aire acondicionado no enfría') === 'aire');
t('especialidad: refrigeradora', c.mantEspecialidad_('La refri hace ruido') === 'refrigeradora');
t('especialidad: secadora cuenta como lavadora', c.mantEspecialidad_('Secadora no calienta') === 'lavadora');
t('especialidad: lo general queda general', c.mantEspecialidad_('Bisagra floja en el clóset') === '');

const vendors = [
  { id: 'v1', email: 'a@x', categoria: 'EPI Mantenimiento', tipo: 'interno' },
  { id: 'v2', email: 'b@x', categoria: 'Mantenimiento general', tipo: 'externo' },
  { id: 'v3', email: 'c@x', categoria: 'Limpieza', tipo: 'interno' },
  { id: 'v4', email: 'd@x', categoria: 'Fumigación', tipo: 'externo' },
  { id: 'v5', email: 'e@x', categoria: 'Lavadoras', tipo: 'externo', especialidad: 'lavadora' },
  { id: 'v6', email: 'f@x', categoria: 'EPI Mantenimiento', tipo: 'interno', active: false },
];
const gral = c.mantTecnicos_(vendors, '');
t('técnicos generales: el interno de mantenimiento y el externo (sin limpieza, fumigación, inactivos ni especializados)', gral.map(v => v.id).join() === 'v1,v2', gral.map(v => v.id));
t('especializados: solo el proveedor de esa especialidad', c.mantTecnicos_(vendors, 'lavadora').map(v => v.id).join() === 'v5');
t('sin proveedor de aires, nadie', c.mantTecnicos_(vendors, 'aire').length === 0);

const T0 = 1_000_000;
let of = J(gen);
let r = c.mantOfrecer_(of, gral, {}, T0);
t('empate de carga → primero el interno, con reloj de 30 min', r.avisar.join() === 'v1' && of.venceEn === T0 + 30 * 60000, r);
of = J(gen); r = c.mantOfrecer_(of, gral, { v1: 2 }, T0);
t('primero al que tiene menos trabajos esa semana', r.avisar.join() === 'v2', r);
const esp = J(lav); r = c.mantOfrecer_(esp, c.mantTecnicos_(vendors, 'aire'), {}, T0);
t('especializado sin proveedor espera y no se le ofrece a nadie', esp.estado === 'espera_proveedor' && r.avisar.length === 0, esp);

of = J(gen); c.mantOfrecer_(of, gral, {}, T0);
t('otro técnico no puede responder una oferta ajena', c.mantResponder_(J(of), 'v2', 'toma', '', T0 + 1, ['v1', 'v2']).error === 'no_es_tuya');
t('con el reloj en cero ya no se puede tomar', c.mantResponder_(J(of), 'v1', 'toma', '', T0 + 31 * 60000, ['v1', 'v2']).error === 'vencida');
let x = c.mantResponder_(J(of), 'v1', 'toma', '', T0 + 1, ['v1', 'v2']);
t('Quiero tomarlo → queda suyo', x.ok && x.oferta.estado === 'tomada' && x.oferta.tomadaPor === 'v1' && !x.siguiente, x);
x = c.mantResponder_(J(of), 'v1', 'nopuedo', '2026-12-28', T0 + 1, ['v1', 'v2']);
t('No puedo + otra salida → se queda con ese día', x.ok && x.oferta.estado === 'tomada' && x.oferta.fecha === '2026-12-28', x);
t('No puedo con un día que no es salida → no', c.mantResponder_(J(of), 'v1', 'nopuedo', '2026-12-26', T0 + 1, ['v1', 'v2']).error === 'fecha');
const o2 = J(of); x = c.mantResponder_(o2, 'v1', 'nopuedo', '', T0 + 1, ['v1', 'v2']);
t('No puedo sin otro día → pasa al siguiente', x.ok && x.siguiente, x);
r = c.mantOfrecer_(o2, gral, {}, T0 + 2);
t('el siguiente es el otro técnico', r.avisar.join() === 'v2' && o2.vendorId === 'v2', r);
c.mantResponder_(o2, 'v2', 'nopuedo', '', T0 + 3, ['v1', 'v2']); r = c.mantOfrecer_(o2, gral, {}, T0 + 4);
t('si todos dicen que no → «nadie»', o2.estado === 'nadie' && r.avisar.length === 0, o2);

const urg = J(gen); urg.urgente = true; r = c.mantOfrecer_(urg, gral, {}, T0);
t('urgente: a todos a la vez, reloj de 10 min', r.avisar.join() === 'v1,v2' && urg.venceEn === T0 + 10 * 60000, r);
const ua = c.mantResponder_(urg, 'v2', 'toma', '', T0 + 5, ['v1', 'v2']);
t('urgente: el primero que lo toma se lo queda', ua.ok && urg.tomadaPor === 'v2');
t('urgente: el segundo ve «ya lo tomó otro»', c.mantResponder_(urg, 'v1', 'toma', '', T0 + 6, ['v1', 'v2']).error === 'ya_lo_tomo_otro');

const conCodigo = J(gen); conCodigo.codigoAcceso = '1234'; conCodigo.estado = 'oferta';
t('la oferta nunca lleva el código de acceso', !('codigoAcceso' in c.mantVistaTecnico_(conCodigo, 'v1')));
conCodigo.tomadaPor = 'v1';
t('tampoco ya tomada (lo ve en su Programa)', !JSON.stringify(c.mantVistaTecnico_(conCodigo, 'v1')).includes('1234'));

t('carga: cuenta lo tomado en la misma semana', JSON.stringify(c.mantCargas_('2026-12-25', [{ estado: 'tomada', tomadaPor: 'v1', fecha: '2026-12-21' }, { estado: 'tomada', tomadaPor: 'v1', fecha: '2026-12-30' }], [])) === '{"v1":1}');

t('push: el external_id es epi_<id>, nunca el correo', c.pushEpiAlias_('v1') === 'epi_v1' && c.pushEpiAlias_('a@b.com') === 'epi_abcom');
const cuerpo = c.pushEpiCuerpo_('app', ['epi_v1'], 'Tienes un trabajo', 'Llama al 5555 1234 o escribe a x@y.com', '');
t('push: el texto no lleva teléfonos ni correos', !/5555|x@y/.test(cuerpo.contents.es), cuerpo.contents.es);

process.exit(fallo);
