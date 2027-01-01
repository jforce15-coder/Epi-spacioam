/* Mantenimiento en día de salida y oferta con reloj (Epi como Oscar, paso 1 · T2 a T6; 23-dic-2026), con dobles.
   1. Las reglas puras. 2. Por route(), con TODO el Apps Script y las sesiones de permisos-equipo.js: qué puede cada papel,
   apagado sin llaves o sin EPI_MANT_AUTO, y que leer no crea ni cambia ninguna hoja.
   Uso: node .github/mant-oferta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const dir = path.join(path.resolve(process.argv[2] || '.'), 'apps-script');
const buf = b => typeof b === 'string' ? Buffer.from(b) : Buffer.from(Array.from(b).map(x => x & 255));
const ctx = vm.createContext({ console, Utilities: { computeHmacSha256Signature: (d, k) => Array.from(crypto.createHmac('sha256', k).update(d).digest()), base64EncodeWebSafe: b => buf(b).toString('base64url') } });
vm.runInContext(fs.readFileSync(path.join(dir, 'mantoferta.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(dir, 'pushepi.js'), 'utf8'), ctx);
const c = vm.runInContext('({mantPlanear_, mantOfrecer_, mantResponder_, mantTecnicos_, mantEspecialidad_, mantCargas_, mantVistaTecnico_, mantSinSalida_, mantTexto_, mantTipoDano_, mantDanoAbierto_, pushEpiAlias_, pushEpiCuerpo_})', ctx);
let fallo = 0;
const t = (n, ok, info) => { console.log((ok ? '✓ ' : '::error::') + n); if (!ok) { fallo = 1; if (info !== undefined) console.log('  dio ' + JSON.stringify(info)); } };
const J = x => JSON.parse(JSON.stringify(x));

const DRIVE = 'https://drive.google.com/uc?export=view&id=prueba_';
let n_ = 0; const planear = o => c.mantPlanear_(Object.assign({ uuid: () => 'u' + (++n_) }, o));
const hoy = '2026-12-23';
const dano = (id, prop, fecha, desc, extra) => Object.assign({ id, categoria: 'Reporte de Daños', propiedad: prop, fecha, descripcion: desc, danios: [{ desc, fotos: [DRIVE + id] }] }, extra || {});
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
const plan = planear({ hoy, reps, reservas, ofertas: [] });
const gen = plan.nuevas.find(o => !o.especialidad), lav = plan.nuevas.find(o => o.especialidad === 'lavadora');
t('los daños del mismo apartamento van en un solo trabajo', gen && gen.danos.map(d => d.id).join() === 'd1,d2', gen);
t('cae en la primera salida después de hoy, de 11:00 a 15:00', gen && gen.fecha === '2026-12-25' && gen.hora === '11:00' && gen.horaFin === '15:00', gen);
t('«otro día» solo ofrece salidas dentro de 7 días', gen && gen.salidas.join() === '2026-12-25,2026-12-28', gen && gen.salidas);
t('la lavadora va aparte, como especializada', lav && lav.danos[0].id === 'd3', plan.nuevas);
t('un apartamento sin salida en 7 días queda en «sin salida»', plan.sinSalida.join() === 'Zona 4 - Torre B - 302', plan.sinSalida);
t('un daño de más de 30 días no se programa solo', plan.viejos.join() === 'd5', plan.viejos);
t('lo resuelto, lo ya programado y las limpiezas no entran', !JSON.stringify(plan.nuevas).match(/"d6"|"d7"|"l1"/));
t('el detalle trae fotos del daño', gen.danos[0].fotos[0] === DRIVE + 'd1');
const plan2 = planear({ hoy, reps, reservas, ofertas: J(plan.nuevas) });
t('correr dos veces no duplica', plan2.nuevas.length === 0, plan2.nuevas);
const nadie = J(gen); nadie.estado = 'cancelada'; nadie.motivo = 'nadie';
const plan3 = planear({ hoy, reps, reservas, ofertas: [nadie, J(lav)] });
t('si nadie lo tomó, se arma en la salida siguiente', plan3.nuevas.length === 1 && plan3.nuevas[0].fecha === '2026-12-28', plan3.nuevas);

t('especialidad: aire', c.mantEspecialidad_('El aire acondicionado no enfría') === 'aire');
t('especialidad: refrigeradora', c.mantEspecialidad_('La refri hace ruido') === 'refrigeradora');
t('especialidad: secadora cuenta como lavadora', c.mantEspecialidad_('Secadora no calienta') === 'lavadora');
t('especialidad: lo general queda general', c.mantEspecialidad_('Bisagra floja en el clóset') === '');

const vendors = [
  { id: 'v1', email: 'a@x', categoria: 'EPI Mantenimiento', tipo: 'interno' },
  { id: 'v2', email: 'b@x', categoria: 'Mantenimiento general', tipo: 'externo', recibeOfertas: true },
  { id: 'v3', email: 'c@x', categoria: 'Limpieza', tipo: 'interno' },
  { id: 'v4', email: 'd@x', categoria: 'Fumigación', tipo: 'externo' },
  { id: 'v5', email: 'e@x', categoria: 'Lavadoras', tipo: 'externo', especialidad: 'lavadora', recibeOfertas: true },
  { id: 'v6', email: 'f@x', categoria: 'EPI Mantenimiento', tipo: 'interno', active: false },
  { id: 'v7', email: 'g@x', categoria: 'Mantenimiento general', tipo: 'externo' },
  { id: 'v8', email: 'h@x', categoria: 'Jardinería', tipo: 'externo' },
  { id: 'v9', email: 'i@x', categoria: 'Lavadoras', tipo: 'externo', especialidad: 'lavadora' },
  { id: 'v10', email: 'j@x', categoria: 'EPI Mantenimiento' },
  { id: 'v11', email: 'k@x', categoria: 'Mantenimiento general', tipo: 'externo', recibeOfertas: 'si' },
];
const gral = c.mantTecnicos_(vendors, '');
t('técnicos generales: el interno de mantenimiento y el externo con su marca (nunca un externo sin ella, limpieza, inactivos ni especializados)', gral.map(v => v.id).join() === 'v1,v2', gral.map(v => v.id));
t('especializados: solo el proveedor de esa especialidad', c.mantTecnicos_(vendors, 'lavadora').map(v => v.id).join() === 'v5');
{ const app = fs.readFileSync(path.join(dir, '..', 'app.jsx'), 'utf8'), i = app.indexOf('function epiEsMant('), p = vm.createContext({}); vm.runInContext(app.slice(i, app.indexOf('\n}', i) + 2), p); const activos = vendors.filter(v => v.active !== false);
  t('la pantalla usa la misma regla que el servidor', activos.map(v => p.epiEsMant(v)).join() === activos.map(v => ctx.mantEsTecnico_(v)).join() && activos.some(v => p.epiEsMant(v)), activos.map(v => [v.id, p.epiEsMant(v), ctx.mantEsTecnico_(v)])); }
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

{ const u = J(gen); u.urgente = true; c.mantOfrecer_(u, gral, {}, T0); const antes = u.historial.length, dice = q => c.mantResponder_(u, q, 'nopuedo', '', T0 + 1, ['v1', 'v2']);
  const r1 = dice('v1'), r2 = dice('v1'), r3 = dice('v2'); for (let i = 0; i < 30; i++) dice('v1');
  t('el «no puede» de una persona se anota una vez por oferta', r1.ok && !r1.igual && r2.ok && r2.igual && r3.ok && !r3.igual && u.historial.length === antes + 2 && u.historial.filter(h => h.que === 'no puede').map(h => h.quien).join() === 'v1,v2', u.historial);
  const l = J(gen); l.historial = Array.from({ length: 80 }, (_, i) => ({ t: i, que: 'x' })); c.mantOfrecer_(l, gral, {}, T0); t('el historial de una oferta guarda los últimos 50 pasos', l.historial.length === 50 && l.historial[49].que === 'ofrecida' && l.historial[0].t === 31, l.historial.length); }

const conCodigo = J(gen); conCodigo.codigoAcceso = '1234'; conCodigo.estado = 'oferta';
t('la oferta nunca lleva el código de acceso', !('codigoAcceso' in c.mantVistaTecnico_(conCodigo, 'v1')));
conCodigo.tomadaPor = 'v1';
t('tampoco ya tomada (lo ve en su Programa)', !JSON.stringify(c.mantVistaTecnico_(conCodigo, 'v1')).includes('1234'));

t('carga: cuenta lo tomado en la misma semana', JSON.stringify(c.mantCargas_('2026-12-25', [{ estado: 'tomada', tomadaPor: 'v1', fecha: '2026-12-21' }, { estado: 'tomada', tomadaPor: 'v1', fecha: '2026-12-30' }], [])) === '{"v1":1}');

const al = c.pushEpiAlias_('v1', 'llave');
t('push: el alias no trae el número de ficha, cambia por persona y por llave, y sin llave no hay', /^epi_[A-Za-z0-9]{20,32}$/.test(al) && !al.includes('v1') && al !== c.pushEpiAlias_('v2', 'llave') && al !== c.pushEpiAlias_('v1', 'otra') && al === c.pushEpiAlias_('v1', 'llave') && c.pushEpiAlias_('v1', '') === '' && c.pushEpiAlias_('', 'llave') === '', al);
const cuerpo = c.pushEpiCuerpo_('app', [al], 'Tienes un trabajo', 'Llama al 5555 1234 o escribe a x@y.com', '');
t('push: el texto no lleva teléfonos ni correos', !/5555|x@y/.test(cuerpo.contents.es), cuerpo.contents.es);

/* Cada oferta con su propio número */
{ const res = ['501', '502'].map(u => ({ propiedad: 'Zona 10 - Edificio de Nombre Muy Largo Norte - ' + u, checkOut: '2026-12-25' })), dos = res.map((x, i) => dano('e' + i, x.propiedad, '2026-12-22', 'Bisagra floja'));
  const p = planear({ hoy, reps: dos, reservas: res, ofertas: [] }).nuevas; t('501 y 502 del mismo edificio son dos ofertas con número distinto', p.length === 2 && new Set(p.map(o => o.id)).size === 2 && p.every(o => /^of_u\d+$/.test(o.id)), p.map(o => o.id));
  const tomada = Object.assign(J(p[0]), { estado: 'tomada', tomadaPor: 'v1' }), q = planear({ hoy, reps: dos.concat(dano('e9', res[0].propiedad, '2026-12-23', 'Otra cosa nueva')), reservas: res, ofertas: [tomada, J(p[1])] }).nuevas;
  t('un daño nuevo en un apartamento ya tomado ese día es otra oferta', q.length === 1 && q[0].danos.map(d => d.id).join() === 'e9' && q[0].fecha === tomada.fecha && q[0].id !== tomada.id, q); }

/* Las fotos, solo de Drive */
{ const u = ['https://otro.sitio/x.jpg', 'http://drive.google.com/uc?id=1', 'https://drive.google.com.otro.sitio/x', 'data:image/png;base64,AA', DRIVE + '"><b>', 'https://lh3.googleusercontent.com/d/abc', DRIVE + 'ok'], r1 = dano('f1', 'Zona 10 - Torre A - 501', '2026-12-22', 'Foco'); r1.danios[0].fotos = u;
  const o = planear({ hoy, reps: [r1], reservas, ofertas: [] }).nuevas[0], ve = c.mantVistaTecnico_(Object.assign(J(o), { danos: [{ id: 'f1', desc: 'x', fotos: u }] }), 'v1');
  t('de las fotos de un daño solo viajan las de Drive', [o.danos[0].fotos, ve.danos[0].fotos].every(l => l.join() === ['https://lh3.googleusercontent.com/d/abc', DRIVE + 'ok'].join()), [o.danos[0].fotos, ve.danos[0].fotos]); }

/* Los textos de un daño, sin contactos ni códigos */
const limpio = [['Gotea. Llamar al 5555-1234', /5555/], ['Escribir a x@y.com', /@/], ['El código de la puerta es 4821#', /4821/], ['clave: 9087', /9087/], ['PIN 1122 del lobby', /1122/], ['Ver https://x.com/a?b=1', /https/],
  ['El código es 1234/5678 de la puerta', /1234|5678/], ['clave 9087 / 6655#', /9087|6655/], ['código: 4821 | 7733', /4821|7733/], ['PIN 1122 o 3344', /1122|3344/], ['Claves 1122 y 3344', /1122|3344/], ['código 12/34/56', /12|34|56/], ['código 1234/B5678', /1234|5678/]];
limpio.push(['codigo de la puerta principal es 1234', /1234/], ['marcar 4821#', /4821|#/], ['caja de llaves 0457', /0457/], ['acceso 4821', /4821/], ['lockbox: 4821', /4821/], ['El código de la entrada:\n\n4821', /4821/], ['Código\r\n482', /482/], ['codigos 1234, 5678', /1234|5678/],
  ['La puerta no cierra 4821', /4821/], ['Tocar *482', /482/], ['Tocar *\n48', /48/], ['Entrar con 4 8 2 1', /4 8|2 1/], ['Son 48-21-33', /48|21|33/], ['Clave del candado de la bodega de atrás, la azul: 482', /482/], ['combinación 12-34-56 y 78-90', /12|34|56|78|90/]);
limpio.forEach(([s, no]) => t('texto limpio: ' + s.replace(/\d/g, '#').replace(/\s+/g, ' '), !no.test(c.mantTexto_(s)), c.mantTexto_(s)));
/* Lo que dice la oferta: el tipo de daño, con palabras fijas */
[['La puerta principal no cierra', 'Puerta o cerradura'], ['Gotea el lavamanos', 'Plomería'], ['Foco fundido en la sala', 'Luz o electricidad'], ['El aire no enfría', 'Aire acondicionado'], ['La refri no enfría', 'Refrigeradora'], ['La lavadora no centrifuga', 'Lavadora o secadora'], ['Algo raro, preguntar a Persona Inventada', 'Daño reportado'], ['', 'Daño reportado'], ['Se rompió la cama y hay un foco quemado', 'Luz o electricidad · Mueble']].forEach(([s, e]) => t('tipo de daño: ' + (s || '(vacío)') + ' → ' + e, c.mantTipoDano_(s) === e, c.mantTipoDano_(s)));
{ const r1 = dano('f2', 'Zona 10 - Torre A - 501', '2026-12-22', 'Persona Inventada rompió la silla, su cuarto es el 9'), o = planear({ hoy, reps: [r1], reservas, ofertas: [] }).nuevas[0]; t('la oferta nunca lleva el texto libre del reporte', o.danos[0].desc === 'Mueble' && !/Inventada|cuarto/.test(JSON.stringify(o)), o); }
['Foco fundido en la sala 2', 'El código no sirve y la chapa gira', 'Cambiar 2/3 de los focos', 'La cocina y 2 focos', 'La refri marca 12 grados', 'Faltan 3 tornillos de la mesa'].forEach(s => t('texto que se queda igual: ' + s, c.mantTexto_(s) === s, c.mantTexto_(s)));
const tom = { estado: 'tomada', fecha: '2026-12-25', propiedad: 'Zona 10 - Torre A - 501' };
t('un trabajo tomado cuya salida desapareció se avisa; con su salida, o sin reservas que mirar, no', c.mantSinSalida_([tom], [{ propiedad: 'x', checkOut: '2026-12-25' }], hoy).length === 1 && !c.mantSinSalida_([tom], reservas, hoy).length && !c.mantSinSalida_([tom], [], hoy).length);

/* ── 2. Por route(), con cada papel ── */
const { mundo, EQUIPO, ROBOT } = require('./permisos-equipo.js');
const mas = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), PROP = 'Zona 10 - Torre A - 501', LLAVES = { ONESIGNAL_EPI_APP_ID: 'app-de-prueba', ONESIGNAL_EPI_KEY: 'os_v2_prueba' }, TODO = Object.assign({ EPI_MANT_AUTO: '1' }, LLAVES);
const gente = () => EQUIPO().map(v => (v.id === 'v5' ? Object.assign(v, { categoria: 'Mantenimiento general', recibeOfertas: true }) : v.id === 'v4' ? Object.assign(v, { categoria: 'EPI Mantenimiento' }) : v));   // ext y eva son de mantenimiento; ana, de limpieza
const SEIS = { triggerUid: 'activador-6pm' };   // lo que Apps Script le da a la corrida de las 6 pm
const M = props => {
  const w = mundo({ props, cfg: [['vendors', JSON.stringify(gente())], ['vendors_n', '1'], ['company', '{}'], ['props', JSON.stringify([{ name: PROP, codigoAcceso: '4821' }])],
    ['reservas', JSON.stringify([{ propiedad: PROP, checkOut: mas(2), huesped: 'Persona de prueba' }, { propiedad: PROP, checkOut: mas(4) }])]] });
  const C = w.cx.COLS.slice(0, 27), fila = Object.fromEntries(C.map(k => [k, ''])); Object.assign(fila, { id: 'd1', categoria: 'Reporte de Daños', propiedad: PROP, fecha: mas(-1), danios: JSON.stringify([{ desc: 'La puerta no cierra. Llamar al 5555-1234', fotos: [DRIVE + 'x1'] }]) });
  w.hojas.Reportes = [C.slice(), C.map(k => fila[k])];   // la hoja como está hoy: 27 columnas
  w.push = []; w.correos = []; w.cx.notify = p => { w.correos.push(p); return { ok: true }; };
  const red = w.cx.uf_; w.cx.uf_ = (u, p, x) => { if (!/^https:\/\/api\.onesignal\.com\//.test(u)) return red(u, p, x); w.push.push(JSON.parse(p.payload)); return { getResponseCode: () => 200, getContentText: () => '{"id":"n1"}' }; };
  w.a = (q, action, x) => (r => r.data || r)(w.pide(q === 'robot' ? '' : q, Object.assign({ action }, q === 'robot' ? { robot: ROBOT } : {}, x)));
  w.foto = () => JSON.stringify([w.hojas, w.cfg]);
  return w;
};
const ACC = { pushConfig: {}, pushRegistrar: { estado: 'activo' }, ofertasMias: {}, ofertaResponder: { id: 'x', decision: 'toma' }, ofertasAdmin: {}, ofertaUrgente: { id: 'x' }, mantPlan: {}, pushPrueba: { vendorId: 'v5' } };
const FICHA = ['pushConfig', 'pushRegistrar', 'ofertasMias', 'ofertaResponder'], ADMIN = ['ofertasAdmin', 'ofertaUrgente', 'mantPlan'];
const PUEDE = { jefa: ADMIN.concat('pushPrueba'), marcado: ADMIN.concat('pushPrueba'), robot: ['ofertasAdmin', 'mantPlan'], segundo: ADMIN, ext: FICHA, eva: FICHA, ana: [], baja: [], nadie: [], otraapp: [], '': [] };
t('cada acción nueva dice qué papel pide', JSON.stringify(Object.keys(M().cx.MANT_ACCIONES_).sort()) === JSON.stringify(Object.keys(ACC).sort()));
for (const q of Object.keys(PUEDE)) {
  const mal = Object.keys(ACC).filter(a => { const w = M(TODO), r = w.a(q, a, Object.assign({ vendorId: 'v5' }, ACC[a])), no = r && r.ok === false && ['permiso', 'sesion', 'session', 'sin_permiso'].includes(r.error); return PUEDE[q].includes(a) ? no : !no || w.push.length > 0 || Object.keys(r).length > 2; });
  t((q || 'sin sesión') + ': puede ' + (PUEDE[q].length ? 'solo ' + PUEDE[q].join(', ') : 'nada de esto'), !mal.length, mal);
}
{ const w = M(TODO), r = w.a('ext', 'pushConfig', { vendorId: 'v4' }), e = w.a('eva', 'pushConfig', { vendorId: 'v5' }); t('el alias es el de la ficha de la sesión, diga lo que diga la pantalla', r.alias && r.alias === w.cx.pushEpiAlias_('v5', LLAVES.ONESIGNAL_EPI_KEY) && e.alias !== r.alias && !JSON.stringify(r).includes(LLAVES.ONESIGNAL_EPI_KEY), r);
  w.a('ext', 'pushRegistrar', { estado: 'activo', vendorId: 'v4' }); t('y los avisos quedan anotados en esa misma ficha', Object.keys(JSON.parse(w.props.EPI_AVISOS)).join() === 'v5'); }

{ const pide = (q, a) => { const w = M(TODO); w.cx.mantSalidasCron_(SEIS); w.push.length = 0; const r = w.pide(q, Object.assign({ action: a, robot: ROBOT, id: JSON.parse(w.hojas.Ofertas[1][4]).id, vendorId: 'v5' })); return [(r.data || r).ok === true, w.push.length]; };
  t('los avisos a un teléfono los pide una persona administradora: con la llave del robot manda su propio papel', ['ofertaUrgente', 'pushPrueba'].every(a => pide('jefa', a).join() === 'true,1' && ['', 'ana', 'ext', 'eva'].every(q => pide(q, a).join() === 'false,0')) && pide('segundo', 'pushPrueba').join() === 'false,0'); }
{ const w = M(TODO), viejo = w.cfg.find(f => f[0] === 'vendors'), l = JSON.parse(viejo[1]); l.forEach(v => { delete v.recibeOfertas; if (v.id === 'v4') v.categoria = 'EPI Limpieza'; }); viejo[1] = JSON.stringify(l);
  const h = w.cx.mantSalidasCron_(SEIS); t('un proveedor externo sin su marca no recibe nada solo: ni la oferta, ni el aviso, ni la pantalla', h.nuevas.length === 1 && h.nuevas[0].estado === 'nadie' && !w.push.length && w.a('ext', 'ofertasMias').error === 'permiso' && w.a('ext', 'pushConfig').error === 'permiso' && w.a('jefa', 'pushPrueba', { vendorId: 'v5' }).error === 'tecnico', h); }

/* «programar» la corre administración o el robot, y solo el activador de las 6 pm arma ofertas */
{ const corre = (q, extra) => { const w = M(TODO); let veces = 0, dio; const real = w.cx.mantSalidasCron_; w.cx.syncReservas = () => { veces++; return { ok: true }; }; w.cx.mantSalidasCron_ = e => (dio = real(e)); const r = w.pide(q, Object.assign({ action: 'programar' }, extra)); return { r, veces, dio, ofertas: (w.hojas.Ofertas || []).length, push: w.push.length, w }; };
  t('programar: solo administración y el robot', ['ana', 'ext', 'eva', 'nadie', 'otraapp', 'baja', ''].every(q => { const x = corre(q); return x.r.ok === false && !x.veces; }) && ['jefa', 'marcado', 'segundo'].every(q => { const x = corre(q); return x.r.ok && x.veces === 1; }) && corre('', { robot: ROBOT }).veces === 1);
  const a = corre('jefa'); t('  a mano reparte limpiezas y no arma ofertas', a.dio && a.dio.aMano === true && !a.ofertas && !a.push, a.dio);
  const b = corre('jefa', { triggerUid: 'inventado', e: SEIS }); t('  diga lo que diga el pedido', b.dio && b.dio.aMano === true && !b.ofertas, b.dio);
  a.w.cx.epiSaltarActivador_ = () => false; a.w.cx.cronProgramar18(SEIS); t('  y la corrida de las 6 pm sí', (a.w.hojas.Ofertas || []).length === 2 && a.w.push.length === 1, a.w.hojas.Ofertas); }

/* Apagado */
for (const [n, p] of [['sin llaves ni interruptor', {}], ['con el interruptor y sin llaves', { EPI_MANT_AUTO: '1' }], ['con las llaves y sin el interruptor', LLAVES]]) {
  const w = M(p); w.pide('jefa', { action: 'getConfig' }); const antes = w.foto(); w.cx.mantSalidasCron_(SEIS); w.cx.cronOfertas();
  const rs = [['ext', 'ofertasMias'], ['ext', 'ofertaResponder'], ['jefa', 'ofertaUrgente']].map(([q, a]) => w.a(q, a, ACC[a])); for (const q of ['jefa', 'segundo']) for (const a of ['ofertasAdmin', 'mantPlan']) w.a(q, a);
  const lee = w.pide('jefa', { action: 'getAll', light: 1 }); w.pide('jefa', { action: 'getAll' }); w.pide('jefa', { action: 'getReport', id: 'd1' });
  t('apagado ' + n + ': no arma, no ofrece, no avisa y no toca ninguna hoja', rs.every(r => r.ok === false && r.error === 'apagado') && !w.push.length && !w.correos.length && w.foto() === antes, rs);
  t('  y los reportes se leen igual con la hoja de 27 columnas', lee.ok && lee.data.reports.length === 1 && lee.data.reports[0].id === 'd1' && !('seguimiento' in lee.data.reports[0]), lee);
  if (!p.ONESIGNAL_EPI_KEY) t('  y la app no ofrece instalar ni activar avisos', w.a('ext', 'pushConfig').appId === '' && w.a('ext', 'pushRegistrar', ACC.pushRegistrar).ok === false && w.a('jefa', 'pushPrueba', ACC.pushPrueba).error === 'sin_llaves');
}

/* Apagado no cambia ningún aviso: un mantenimiento cuenta como siempre. Encendido, no es la limpieza de esa salida. */
for (const [p, si] of [[{}, false], [LLAVES, false], [{ EPI_MANT_AUTO: '1' }, false], [TODO, true]]) {
  const w = M(p), fila = { id: 's1', fecha: mas(0), propiedad: PROP, tipo: 'Mantenimiento', estado: 'confirmada', vendorId: 'v5', vendorEmail: 'ext@prueba.test' }, n = 'con ' + (Object.keys(p).length === 3 ? 'todo encendido' : Object.keys(p).join(' y ') || 'nada encendido');
  const S = w.cx.SCHED, D = '2027-03-10', o = { hoy: D, reservas: [{ propiedad: PROP, checkOut: D, checkIn: '2027-03-08' }], props: [{ name: PROP, active: true }], vendors: gente(), ratings: {}, ausencias: [], historial: [] };
  const nuevas = ex => S.revisionMatutina(Object.assign({}, o, { existentes: ex })), base = nuevas([]), cuenta = r => (r.nuevas || []).length + (r.sinAsignar || []).length;
  t(n + ', un mantenimiento ' + (si ? 'no cuenta' : 'cuenta igual que siempre') + ' como la limpieza de ese día, en la red y en la revisión de las 6 am', w.cx.redEsMant_(fila) === si && w.cx.redCubre_(fila) === !si && cuenta(base) > 0 && cuenta(nuevas([Object.assign({}, fila, { fecha: D })])) === (si ? cuenta(base) : 0) && cuenta(nuevas([Object.assign({}, fila, { fecha: D, tipo: 'Limpieza tradicional' })])) === 0, [w.cx.redEsMant_(fila), cuenta(base)]);
}

/* Encendido, de punta a punta */
{ const w = M(TODO), h = w.cx.mantSalidasCron_(SEIS), plan = w.a('jefa', 'ofertasAdmin');
  t('la corrida arma el trabajo en la primera salida y avisa a un solo técnico', h.nuevas.length === 1 && h.nuevas[0].fecha === mas(2) && w.push.length === 1 && w.push[0].include_aliases.external_id.length === 1, h);
  t('el aviso dice lugar, día y tiempo, y nada más', /^Torre A 501 · .+, 11:00 a 15:00\. Tienes 30 min para tomarlo\.$/.test(w.push[0].contents.es) && w.push[0].headings.es === 'Tienes un trabajo' && !/4821|5555|Persona/.test(JSON.stringify(w.push)), w.push[0]);
  const de = { v5: 'ext', v4: 'eva' }[plan.ofertas[0].vendorId], otro = de === 'ext' ? 'eva' : 'ext', id = plan.ofertas[0].id, mia = w.a(de, 'ofertasMias').ofertas[0];
  t('el técnico ve su oferta sin código, teléfono, reporte, historial ni a quién más se le ofreció', mia && !/4821|5555|"d1"|Persona|historial|ofrecidoA|vendorId/.test(JSON.stringify(mia)) && mia.danos[0].desc === 'Puerta o cerradura', mia);
  t('a otro técnico no le sale, ni la puede tomar', w.a(otro, 'ofertasMias').ofertas.length === 0 && w.a(otro, 'ofertaResponder', { id, decision: 'toma', vendorId: plan.ofertas[0].vendorId }).error === 'no_es_tuya');
  t('correr otra vez no duplica ni vuelve a avisar', w.cx.mantSalidasCron_(SEIS).nuevas.length === 0 && w.push.length === 1);
  const r = w.a(de, 'ofertaResponder', { id, decision: 'toma' }), prog = w.cx.schedRead_().filter(s => s.tipo === 'Mantenimiento');
  t('al tomarlo entra a su programación, una vez, y le llega el correo de siempre', r.ok && r.oferta.tuya && !/4821/.test(JSON.stringify(r)) && prog.length === 1 && prog[0].vendorId === plan.ofertas[0].vendorId && prog[0].fecha === mas(2) && prog[0].origen === 'manual' && prog[0].id === 'sc_' + id && prog[0].key.endsWith('|mant|' + id) && w.correos.length === 1 && w.correos[0].type === 'mantenimientoProgramado' && w.correos[0].data.dano === '1. Puerta o cerradura', [r, prog]);
  const rep = w.pide('jefa', { action: 'getAll', light: 1 }).data.reports[0];
  t('el daño queda con su mantenimiento programado', rep.mantProgramado && rep.mantProgramado.fecha === mas(2), rep);
  t('un mantenimiento no cuenta como la limpieza de esa salida', !w.cx.redCubre_(prog[0]) && w.cx.redCubre_(Object.assign({}, prog[0], { tipo: 'Limpieza tradicional' }))); }
{ const w = M(TODO); w.cx.mantSalidasCron_(SEIS); w.push.length = 0; const id = w.a('segundo', 'ofertasAdmin').ofertas[0].id;
  const r = w.a('segundo', 'ofertaUrgente', { id }), r2 = w.a('jefa', 'ofertaUrgente', { id });
  t('urgente: una sola vez, a todos los de mantenimiento y a nadie más', r.ok && r2.ok === false && w.push.length === 1 && w.push[0].include_aliases.external_id.length === 2 && w.push[0].headings.es === 'Trabajo urgente', [r, r2]);
  const a = w.a('ext', 'ofertaResponder', { id, decision: 'toma' }), b = w.a('eva', 'ofertaResponder', { id, decision: 'toma' }); t('urgente: el primero se lo queda y al otro se le dice', a.ok && b.error === 'ya_lo_tomo_otro', [a, b]);
  { const w = M(TODO); w.cx.mantSalidasCron_(SEIS); const id = w.a('jefa', 'ofertasAdmin').ofertas[0].id; w.a('jefa', 'ofertaUrgente', { id }); const h = () => JSON.parse(w.hojas.Ofertas[1][4]).historial.length, bit = () => JSON.stringify(w.hojas).length; const a0 = h(); w.a('ext', 'ofertaResponder', { id, decision: 'nopuedo' }); const a1 = h(), b1 = bit(); let ok = true; for (let i = 0; i < 5; i++) ok = ok && w.a('ext', 'ofertaResponder', { id, decision: 'nopuedo' }).ok;
    t('  repetir «No puedo» no escribe nada más en la hoja', ok && a1 === a0 + 1 && h() === a1 && bit() === b1, [a0, a1, h()]); }
  t('quién tiene avisos solo lo ve el principal', Object.keys(w.a('segundo', 'ofertasAdmin').avisos).length === 0 && !/desc|codigo/.test(JSON.stringify(w.a('segundo', 'ofertasAdmin').ofertas))); }
{ const w = M(TODO); w.cx.mantSalidasCron_(SEIS); const f = w.hojas.Ofertas.find(x => String(x[4]).includes('"oferta"')), o = JSON.parse(f[4]); o.venceEn = 1; f[4] = JSON.stringify(o); w.push.length = 0; w.cx.cronOfertas();
  const o2 = JSON.parse(w.hojas.Ofertas[1][4]); t('se acabó el reloj: pasa al otro técnico', o2.vendorId !== o.vendorId && o2.estado === 'oferta' && w.push.length === 1, o2);
  o2.venceEn = 1; w.hojas.Ofertas[1][4] = JSON.stringify(o2); w.push.length = 0; w.cx.cronOfertas(); t('y si nadie la toma, se le dice a quien administra', JSON.parse(w.hojas.Ofertas[1][4]).estado === 'nadie' && w.push[0].headings.es === 'Nadie tomó un trabajo' && w.correos.length === 1); }

/* Al tomarla y al marcarla urgente: el daño sigue abierto y esa salida existe */
{ const cambia = { 'quedó resuelto': w => w.pide('segundo', { action: 'saveReport', data: Object.assign(w.pide('segundo', { action: 'getReport', id: 'd1' }).data.report, { dmgStatus: 'resuelto' }) }),
    'ya tiene mantenimiento': w => w.pide('segundo', { action: 'saveReport', data: Object.assign(w.pide('segundo', { action: 'getReport', id: 'd1' }).data.report, { mantProgramado: { fecha: mas(1), email: 'eva@prueba.test' } }) }),
    'ya tiene visita': w => w.pide('segundo', { action: 'saveReport', data: Object.assign(w.pide('segundo', { action: 'getReport', id: 'd1' }).data.report, { visitaProgramada: { fecha: mas(1), email: 'eva@prueba.test' } }) }),
    'se borró': w => { w.hojas.Reportes.splice(1, 1); },
    'su salida ya no existe': w => { w.cfg.find(f => f[0] === 'reservas')[1] = JSON.stringify([{ propiedad: PROP, checkOut: mas(5) }, { propiedad: 'Otra', checkOut: mas(2) }]); } };
  for (const n of Object.keys(cambia)) for (const [q, action, x] of [['', 'ofertaResponder', { decision: 'toma' }], ['', 'ofertaResponder', { decision: 'nopuedo', fecha: mas(4) }], ['jefa', 'ofertaUrgente', {}]]) {
    const w = M(TODO); w.cx.mantSalidasCron_(SEIS); const o = JSON.parse(w.hojas.Ofertas[1][4]); cambia[n](w); w.push.length = w.correos.length = 0;
    const r = w.a(q || { v5: 'ext', v4: 'eva' }[o.vendorId], action, Object.assign({ id: o.id }, x)), o2 = JSON.parse(w.hojas.Ofertas[1][4]);
    t('si el daño ' + n + ', ' + (q ? 'marcar urgente' : x.fecha ? 'elegir otro día' : 'tomarla') + ' cancela la oferta y dice que ya no está', r.ok === false && r.error === 'ya_no_esta' && o2.estado === 'cancelada' && !o2.tomadaPor && o2.motivo !== 'nadie' && !w.push.length && !w.correos.length && !w.cx.schedRead_().some(s => s.tipo === 'Mantenimiento'), [r, o2]); }
  const w = M(TODO); w.cx.mantSalidasCron_(SEIS); const o = JSON.parse(w.hojas.Ofertas[1][4]), q = { v5: 'ext', v4: 'eva' }[o.vendorId], f = w.cfg.find(x => x[0] === 'reservas'), res = f[1]; f[1] = '';
  const r = w.a(q, 'ofertaResponder', { id: o.id, decision: 'toma' }), u = w.a('jefa', 'ofertaUrgente', { id: o.id }); t('si las reservas no se pueden leer, no se toma ni se cancela', r.error === 'sin_reservas' && u.error === 'sin_reservas' && JSON.parse(w.hojas.Ofertas[1][4]).estado === 'oferta', [r, u]);
  f[1] = res; t('  y al volver, se toma otro día que sí tiene salida', w.a(q, 'ofertaResponder', { id: o.id, decision: 'nopuedo', fecha: mas(4) }).ok && w.cx.schedRead_().some(s => s.tipo === 'Mantenimiento' && s.fecha === mas(4)));
  t('un daño con visita programada no se ofrece', !c.mantDanoAbierto_({ id: 'x', categoria: 'Reporte de Daños', visitaProgramada: { fecha: hoy } }) && c.mantDanoAbierto_({ id: 'x', categoria: 'Reporte de Daños' })); }

/* La hoja vieja gana la columna al guardar, sin perder nada */
{ const w = M({}); const r = w.pide('jefa', { action: 'saveReport', data: { id: 'd1', categoria: 'Reporte de Daños', propiedad: PROP, fecha: mas(-1), dmgStatus: 'proceso' } });
  const rep = w.pide('jefa', { action: 'getAll', light: 1 }).data.reports; t('al guardar, la hoja gana la columna «seguimiento» en la 30 y el estado del daño ya no se pierde', r.ok && w.hojas.Reportes[0][29] === 'seguimiento' && w.hojas.Reportes.length === 2 && rep[0].dmgStatus === 'proceso', [r, rep]); }

/* Al cerrar sesión, el teléfono sale de los avisos (con un OneSignal de mentira; las funciones son las de app.jsx) */
(async () => {
  const app = fs.readFileSync(path.join(dir, '..', 'app.jsx'), 'utf8'), trozo = app.slice(app.indexOf('var EPI_OS=null;'), app.indexOf('function epiPushRegistrar('));
  const pagina = (guardado, red = true) => { const p = { hizo: [], ls: Object.assign({}, guardado) }, OS = { init: async () => { p.hizo.push('init'); }, login: async a => { p.hizo.push('login ' + a); }, logout: async () => { p.hizo.push('logout'); } };
    const win = {}; p.cx = vm.createContext({ window: win, localStorage: { getItem: k => (k in p.ls ? p.ls[k] : null), setItem: (k, v) => { p.ls[k] = String(v); }, removeItem: k => { delete p.ls[k]; } }, EPI_YO: { ficha: 'v5' }, EPI_AVISOS_CFG: { ficha: 'v5', p: 1 }, EPI_ADMIN_OF: { t: 1 },
      document: { createElement: () => ({}), head: { appendChild: s => setTimeout(() => (red ? win.OneSignalDeferred.splice(0).forEach(f => f(OS)) : s.onerror(new Error('sin red'))), 0) } } }); vm.runInContext(trozo, p.cx); return p; };
  const p = pagina(); await p.cx.epiPushCargar({ appId: 'app', alias: 'yo' }); p.cx.EPI_YO = null; await p.cx.epiPushSalir();
  t('al cerrar sesión este teléfono sale de los avisos', p.hizo.join() === 'init,login yo,logout' && !('epi:avisosEn' in p.ls) && p.cx.EPI_AVISOS_CFG.p === null, p.hizo);
  const q = pagina(); const va = q.cx.epiPushCargar({ appId: 'app', alias: 'yo' }).catch(() => 'no'); q.cx.EPI_YO = null; await q.cx.epiPushSalir(); t('si salió mientras cargaba, no entra', (await va) === 'no' && !q.hizo.some(x => /^login/.test(x)), q.hizo);
  const s = pagina({ 'epi:avisosEn': 'app' }, false); s.cx.EPI_YO = null; await s.cx.epiPushSalir(); const r = pagina(s.ls); r.cx.EPI_YO = null; await r.cx.epiPushSalir();
  t('si al salir no había señal, sale la próxima vez que se abre', 'epi:avisosEn' in s.ls && r.hizo.join() === 'init,logout' && !('epi:avisosEn' in r.ls), r.hizo);
  const n = pagina(); n.cx.EPI_YO = null; await n.cx.epiPushSalir(); t('sin avisos en este teléfono no carga nada', !n.hizo.length && !n.cx.window.OneSignalDeferred);
  const lo = app.slice(app.indexOf('  function logout() {'), app.indexOf('  function logout() {') + 200), abre = app.slice(app.indexOf('/* Restore session from localStorage */'), app.indexOf('/* Restore session from localStorage */') + 300);
  t('la pantalla lo llama al salir y al abrir sin sesión', lo.includes('epiPushSalir();') && abre.includes('!window.SASesion.leer()) epiPushSalir();'));

  /* B · Tarjeta con barra (Juan, 1-ene-2027): la pantalla ya compilada (app.build.js) corre con un React de mentira y lo que manda el servidor. */
  const build = fs.readFileSync(path.join(dir, '..', 'app.build.js'), 'utf8'), corte = (a, z) => { const i = build.indexOf('function ' + a + '('), j = build.indexOf('function ' + z + '(', i); if (i < 0 || j < 0) throw new Error('falta ' + a + ' en app.build.js'); return build.slice(i, j); };
  if (fs.readFileSync(path.join(dir, '..', 'app.build.v'), 'utf8').trim() !== crypto.createHash('sha1').update(app).digest('hex').slice(0, 12)) console.log('  (app.build.js no está al día con app.jsx: si algo de la tarjeta falla, corre node tools/compilar.js)');
  const codigo = corte('epiReloj', 'EpiAvisosFranja') + corte('EpiOfertas', 'EquipoAvisosFila') + corte('schedDiaNombre', 'schedMinsTxt');
  const pantalla = async (ofertas, { encendido = true, ahora = T0, responde = {} } = {}) => {
    const p = { pedidos: [], st: [], ef: [] }; let n = 0;
    const cx = vm.createContext({ C: {}, location: { search: '' }, URLSearchParams, setInterval: () => 0, clearInterval() {}, document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }, window: {}, Date: class extends Date { static now() { return ahora; } },
      fmtDate: f => f, driveThumb: u => u, epiAvisosCfg: async () => ({ encendido }), apiCall: async (accion, d) => { p.pedidos.push([accion, J(d)]); return accion === 'ofertasMias' ? { ok: true, ofertas, ahora } : responde; },
      useState: v => { const k = n++; if (!(k in p.st)) p.st[k] = typeof v === 'function' ? v() : v; return [p.st[k], x => { p.st[k] = x; }]; },
      useEffect: (fn, deps) => { const k = n++; if (!p.ef[k] || deps.some((d, i) => d !== p.ef[k][i])) { p.ef[k] = deps; fn(); } },
      React: { createElement: (tipo, props, ...h) => ({ tipo, props: props || {}, h: h.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '') }) } });
    vm.runInContext(codigo, cx);
    const todos = (x, f) => !x || typeof x !== 'object' ? [] : (f(x) ? [x] : []).concat(x.h.flatMap(y => todos(y, f)));
    const texto = x => x && typeof x === 'object' ? x.h.map(texto).join('') : String(x === null || x === undefined ? '' : x);
    p.pinta = async () => { for (let i = 0; i < 4; i++) { n = 0; p.arbol = cx.EpiOfertas({ vendor: { id: 'v1' } }); await new Promise(r => setImmediate(r)); } p.texto = texto(p.arbol); p.botones = todos(p.arbol, x => x.tipo === 'button'); p.dice = p.botones.map(texto).filter(Boolean); return p; };
    p.toca = async q => { const b = p.botones.find(x => texto(x).startsWith(q)); if (!b) throw new Error('no hay botón ' + q); b.props.onClick(); return p.pinta(); };
    p.barra = () => (todos(p.arbol, x => x.props.style && /^scaleX/.test(x.props.style.transform || '')).map(x => x.props.style.transform)).join();
    return p.pinta();
  };
  const viva = J(gen); c.mantOfrecer_(viva, gral, {}, T0); const ve = (o, v) => J(c.mantVistaTecnico_(o, v || 'v1'));
  let pa = await pantalla([ve(viva)], { ahora: T0 + 15 * 60000, responde: { ok: true, oferta: { estado: 'tomada', fecha: '2026-12-25', hora: '11:00', horaFin: '15:00' } } });
  t('la tarjeta enseña todo sin abrirla: día, hora, lugar, daños y reloj', ['Tienes un trabajo', 'Viernes 25 de diciembre', '11:00 a 15:00 · Torre A 501', 'Zona 10', '2 daños', 'Sale un huésped', '15:00'].every(x => pa.texto.includes(x)), pa.texto);
  t('y sus botones: tomarlo, no puedo y el detalle', pa.dice.join('|') === 'Quiero tomarlo|No puedo|Ver detalle y fotos', pa.dice);
  t('las fotos del daño salen en la tarjeta (hasta 3)', pa.botones.filter(b => b.props['aria-label'] === 'Ver foto grande').length === 2);
  t('a la mitad del reloj, la barra va por la mitad', pa.barra() === 'scaleX(0.500)', pa.barra());
  await pa.toca('Ver detalle'); t('el detalle dice el tipo de cada daño', ve(viva).danos.every(d => pa.texto.includes(d.desc)) && pa.dice.includes('Cerrar el detalle'), pa.texto);
  await pa.toca('No puedo'); t('«No puedo» ofrece las otras salidas, la más pronto marcada, pasarlo a otro y volver', pa.dice.join('|') === 'Lunes 28 de diciembre11:00 a 15:00La más pronto|Ningún día: pásalo a otro|Mejor lo tomo el 25' && !pa.pedidos.some(x => x[0] === 'ofertaResponder'), pa.dice);
  await pa.toca('Mejor lo tomo'); t('«Mejor lo tomo» regresa a la oferta sin contestar nada', pa.dice[0] === 'Quiero tomarlo' && !pa.pedidos.some(x => x[0] === 'ofertaResponder'));
  await pa.toca('Quiero tomarlo'); t('«Quiero tomarlo» lo contesta una vez y dice dónde quedó', JSON.stringify(pa.pedidos.filter(x => x[0] === 'ofertaResponder').map(x => x[1])) === JSON.stringify([{ id: viva.id, decision: 'toma', fecha: '' }]) && pa.texto.includes('Tomado. Está en tu Programa del viernes 25 de diciembre, de 11:00 a 15:00.'), pa.pedidos);
  pa = await pantalla([ve(viva)], { responde: { ok: false, error: 'ya_lo_tomo_otro' } }); await pa.toca('No puedo'); await pa.toca('Lunes 28');
  t('otro día manda esa salida, y si otro ganó lo dice', JSON.stringify(pa.pedidos.find(x => x[0] === 'ofertaResponder')[1]) === JSON.stringify({ id: viva.id, decision: 'nopuedo', fecha: '2026-12-28' }) && pa.texto.includes('Ya lo tomó otro.'), pa.pedidos);
  const vu = J(gen); vu.urgente = true; c.mantOfrecer_(vu, gral, {}, T0); pa = await pantalla([ve(vu)], { ahora: T0 + 5 * 60000 });
  t('urgente: lo dice y su barra va con el reloj de 10 min', pa.texto.includes('Urgente · para todo el equipo') && pa.barra() === 'scaleX(0.500)', pa.barra());
  const suya = J(viva); c.mantResponder_(suya, 'v1', 'toma', '', T0 + 1, ['v1', 'v2']); pa = await pantalla([ve(suya)]);
  t('lo ya tomado queda en una fila, sin barra ni botones de contestar', pa.dice.length === 1 && pa.dice[0].startsWith('Tomado') && pa.barra() === '', pa.dice);
  pa = await pantalla([ve(viva)], { ahora: T0 + 31 * 60000 }); t('con el reloj en cero la tarjeta se va', !pa.dice.length, pa.dice);
  const sin = ve(viva); delete sin.reloj; sin.danos = [{ desc: 'Plomería', fotos: [] }]; sin.salidas = [sin.fecha]; pa = await pantalla([sin]); const unDano = pa.texto.includes('1 daño') && pa.barra() === '' && pa.dice[0] === 'Quiero tomarlo'; await pa.toca('No puedo');
  t('sin fotos, sin otra salida y con un servidor de antes también se contesta', unDano && pa.texto.includes('No hay otro día de salida') && pa.dice.join('|') === 'Pásalo a otro|Mejor lo tomo el 25', pa.dice);
  pa = await pantalla([ve(viva)], { encendido: false }); t('apagado: no dibuja nada ni pide ofertas', pa.arbol === null && !pa.pedidos.length, pa.pedidos);
  const va2 = corte('VendorApp', 'VendorJobsView'); t('la tarjeta va arriba de la ruta', va2.indexOf('createElement(EpiOfertas') > 0 && va2.indexOf('createElement(EpiOfertas') < va2.indexOf('createElement(VendorInicio') && va2.indexOf('createElement(EpiOfertas') < va2.indexOf('createElement(VendorSchedule'));
  process.exit(fallo);
})().catch(e => { console.error('::error::' + (e && e.stack || e)); process.exit(1); });
