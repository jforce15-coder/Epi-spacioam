/* El seguimiento de un reporte (estado del daño, urgencia, mantenimiento o visita, notas…), con TODO el Apps Script y las
   sesiones de permisos-equipo.js: dónde se guarda, qué cambia y qué recibe cada papel, y que dos guardados a la vez no se pisan
   (Epi como Oscar, paso 1). Uso: node .github/seguimiento-reporte.js [carpeta] */
const { mundo, EQUIPO, ROBOT } = require('./permisos-equipo.js');
let fallo = 0;
const t = (n, ok, info) => { console.log((ok ? '✓ ' : '::error::') + n); if (!ok) { fallo = 1; if (info !== undefined) console.log('  dio ' + JSON.stringify(info)); } };
const J = x => JSON.parse(JSON.stringify(x)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PROP = 'Zona 10 - Torre A - 501', DIA = new Date(Date.now() - 864e5).toISOString().slice(0, 10), OTRO = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
const nota = (id, texto, x) => Object.assign({ id, autor: 'Otra persona', rol: 'Admin', fecha: DIA, texto }, x);
const prog = email => ({ fecha: OTRO, email, nombre: 'Persona', programadoEn: DIA, nota: 'nota del trabajo' });

/* d1: daño que reportó ana · l1: limpieza de ana en corrección · l2: limpieza de eva. visitas: fichas con permiso de visitas. */
const M = ({ visitas = [], seg = {}, titulos = ['borrado', 'pedido', 'seguimiento'], props } = {}) => {
  const w = mundo({ props, cfg: [['vendors', JSON.stringify(EQUIPO().map(v => (visitas.includes(v.id) ? Object.assign(v, { puedeVisitas: true }) : v)))], ['vendors_n', '1'], ['company', '{}'], ['props', JSON.stringify([{ name: PROP }])]] });
  const C = J(w.cx.COLS), fila = (o, n) => C.map(k => (o[k] === undefined ? '' : o[k])).concat(titulos.map(x => (x === 'borrado' ? 'b' + n : x === 'pedido' ? JSON.stringify({ pidio: 5, tarifa: 4 }) : x === 'seguimiento' ? (seg[o.id] ? JSON.stringify(seg[o.id]) : '') : 'z' + n)));
  w.hojas.Reportes = [C.concat(titulos),
    fila({ id: 'd1', categoria: 'Reporte de Daños', propiedad: PROP, fecha: DIA, descripcion: 'Gotea', reportadoPor: 'ana@prueba.test' }, 1),
    fila({ id: 'l1', categoria: 'Limpieza tradicional', propiedad: PROP, fecha: DIA, reportadoPor: 'ana@prueba.test', qaStatus: 'correccion' }, 2),
    fila({ id: 'l2', categoria: 'Limpieza tradicional', propiedad: PROP, fecha: DIA, reportadoPor: 'eva@prueba.test', qaStatus: 'correccion' }, 3)];
  w.anchas = C.length + titulos.length;
  w.lee = (q, x) => w.pide(q === 'robot' ? '' : q, Object.assign({ action: 'getAll', light: 1 }, q === 'robot' ? { robot: ROBOT } : {}, x));
  w.rep = (q, id) => ((w.lee(q).data || {}).reports || []).find(r => r.id === id);
  w.celda = id => { const f = w.hojas.Reportes.find(x => x[0] === id), i = w.hojas.Reportes[0].indexOf('seguimiento'); return f && i >= 0 && f[i] ? JSON.parse(f[i]) : {}; };
  w.fila = id => w.hojas.Reportes.find(x => x[0] === id);
  w.manda = (q, id, cambios) => { const f = w.fila(id), b = Object.fromEntries(C.map((k, i) => [k, f ? f[i] : ''])); return w.pide(q === 'robot' ? '' : q, Object.assign({ action: 'saveReport', data: Object.assign(b, { id }, cambios) }, q === 'robot' ? { robot: ROBOT } : {})); };
  return w;
};
const SEG = { dmgStatus: 'proceso', urgencia: 'alta', mantProgramado: prog('ext@prueba.test'), dmgComments: [nota('c1', 'nota interna')], provComments: [nota('p1', 'nota al proveedor')], qaDuda: 'duda', qaAclaracion: 'respuesta', vendorId: 'v3' };

/* 1. La hoja */
{ const w = M({ seg: { l1: { qaDuda: 'x' } } }), antes = J(w.hojas.Reportes), r = w.manda('jefa', 'd1', { dmgStatus: 'proceso', descripcion: 'Gotea más' }), f = w.fila('d1');
  t('con «borrado» y «pedido» en la 28 y la 29, el seguimiento queda en la 30', r.ok && w.hojas.Reportes[0][29] === 'seguimiento' && igual(JSON.parse(f[29]), { dmgStatus: 'proceso' }), [r, f]);
  t('  la 28 y la 29 quedan igual, y las demás filas también', f[27] === antes[1][27] && igual(w.hojas.Reportes[0], antes[0]) && igual(w.hojas.Reportes.slice(2), antes.slice(2)) && JSON.parse(f[28]).pidio === 5, f);
  t('  y las columnas del reporte se escriben', f[w.cx.COLS.indexOf('descripcion')] === 'Gotea más'); }
{ const w = M({ titulos: ['borrado', 'pedido'] }), a = J(w.hojas.Reportes); ['jefa', 'eva', 'ana'].forEach(q => w.lee(q)); w.pide('jefa', { action: 'getReport', id: 'd1' });
  t('leer no crea la columna ni cambia la hoja', igual(a, w.hojas.Reportes) && w.anchas === 29);
  w.manda('jefa', 'd1', { descripcion: 'x' }); t('  guardar sin nada de seguimiento tampoco', w.hojas.Reportes[0].length === 29 && w.anchas === 29);
  w.manda('jefa', 'd1', { urgencia: 'alta' }); t('  y al guardar uno, la crea en la 30', w.hojas.Reportes[0][29] === 'seguimiento' && w.rep('jefa', 'd1').urgencia === 'alta'); }
{ const w = M({ titulos: [] }); w.manda('jefa', 'd1', { urgencia: 'alta' }); t('una hoja de 27 columnas la gana en la 30, no antes', w.hojas.Reportes[0][29] === 'seguimiento' && !w.hojas.Reportes[0][27] && !w.hojas.Reportes[0][28], w.hojas.Reportes[0].slice(26)); }
{ const w = M({ titulos: ['borrado', 'pedido', 'otra cosa'] }), a = w.fila('d1').slice(27), r = w.manda('jefa', 'd1', { urgencia: 'alta', descripcion: 'y' });
  t('si la 30 tiene otro título no se escribe ahí, y se dice', igual(w.fila('d1').slice(27), a) && w.hojas.Reportes[0][29] === 'otra cosa' && r.data.saved === true && /quedó guardado.*otro título/.test(r.data.aviso), r.data);
  t('  el resto del reporte sí queda', w.fila('d1')[w.cx.COLS.indexOf('descripcion')] === 'y' && w.rep('jefa', 'd1').urgencia === undefined); }
{ const w = M({ titulos: ['borrado', 'pedido', 'otra cosa', 'seguimiento'] }); w.manda('jefa', 'd1', { urgencia: 'alta' });
  t('se busca por su título: si está más allá, se usa esa', JSON.parse(w.fila('d1')[30]).urgencia === 'alta' && w.fila('d1')[29] === 'z1'); }
{ const w = M({ seg: { d1: SEG } }); w.manda('jefa', 'd1', { urgencia: 'baja' }); t('un guardado parcial conserva lo demás', igual(w.celda('d1'), Object.assign({}, SEG, { urgencia: 'baja' })), w.celda('d1'));
  w.manda('jefa', 'd1', { urgencia: '', dmgStatus: 'inventado' }); t('vacío borra, y un valor que no existe no cambia nada', !('urgencia' in w.celda('d1')) && w.celda('d1').dmgStatus === 'proceso');
  const n = w.manda('jefa', 'n9', { categoria: 'Reporte de Daños', propiedad: PROP, fecha: DIA, dmgStatus: 'pendiente' }); t('uno nuevo guarda el suyo en su fila', n.ok && w.celda('n9').dmgStatus === 'pendiente' && w.fila('n9').length === 30, n); }

/* 2. Quién cambia qué */
const TODO = { dmgStatus: 'resuelto', urgencia: 'baja', mantProgramado: prog('ana@prueba.test'), visitaProgramada: prog('ana@prueba.test'), dmgMergedInto: 'x9', dmgMerge: ['x8'], dmgComments: [nota('c9', 'nueva')], provComments: [nota('p9', 'nueva')], qaDuda: 'mi duda', qaAclaracion: 'mi respuesta', vendorId: 'v5' };
const TODAS = Object.keys(TODO).sort(), SUP = ['dmgStatus', 'urgencia', 'dmgMergedInto', 'dmgMerge', 'dmgComments', 'qaAclaracion'];
for (const [q, id, esp] of [['jefa', 'd1', TODAS], ['marcado', 'd1', TODAS], ['segundo', 'd1', TODAS], ['robot', 'd1', TODAS], ['eva', 'd1', SUP], ['eva', 'l1', SUP], ['eva', 'l2', SUP.filter(k => k !== 'qaAclaracion').concat('qaDuda')],
  ['ana', 'd1', []], ['ana', 'l1', ['qaDuda']], ['ana', 'l2', []], ['ext', 'd1', []], ['ext', 'l1', []], ['nadie', 'd1', []], ['nadie', 'l1', []], ['otraapp', 'd1', []], ['baja', 'd1', []], ['', 'd1', []], ['', 'l1', []]]) {
  const w = M(); w.manda(q, id, TODO); const c = Object.keys(w.celda(id)).sort();
  t((q || 'sin sesión') + ' en ' + id + ': cambia ' + (esp.length === TODAS.length ? 'todo' : esp.join(', ') || 'nada'), igual(c, esp.slice().sort()), c);
}
{ const w = M(); w.manda('eva', 'd1', { dmgComments: [nota('c9', 'hola')] }); const c = w.celda('d1').dmgComments[0]; t('la nota de supervisión lleva el nombre de su sesión', c.autor === 'Eva' && c.rol === 'Supervisión' && c.texto === 'hola', c); }
{ const w = M(); for (const [q, a] of [['jefa', 'Jefa'], ['segundo', 'Segundo']]) { w.manda(q, 'd1', { dmgComments: [nota('d' + q, 'x')], provComments: [nota('p' + q, 'x')] }); const c = w.celda('d1'); t('  y la de ' + q + ' también, en las dos listas', [c.dmgComments, c.provComments].every(l => l.at(-1).autor === a && l.at(-1).rol === 'Admin'), c); }
  t('  sin tocar quién escribió las de antes', w.celda('d1').dmgComments[0].autor === 'Jefa');
  w.manda('robot', 'd1', { dmgComments: [nota('r1', 'x', { autor: 'Alma' })] }); t('  y la del robot dice de parte de quién va', w.celda('d1').dmgComments.at(-1).autor === 'Alma'); }
{ const w = M({ seg: { d1: SEG } }); for (const q of ['ana', 'ext', 'nadie', '']) w.manda(q, 'd1', Object.fromEntries(TODAS.map(k => [k, null]))); t('sin el papel tampoco se borra', igual(w.celda('d1'), SEG), w.celda('d1')); }
{ const v = { visitas: ['v3', 'v5'] }, w = M(v), v1 = prog('ana@prueba.test');
  w.manda('ana', 'd1', { visitaProgramada: prog('ext@prueba.test') }); t('visitas: nadie programa la de otra persona', !w.celda('d1').visitaProgramada);
  w.manda('ana', 'd1', { dmgStatus: 'resuelto' }); t('visitas: sin visita suya no marca resuelto', !w.celda('d1').dmgStatus);
  w.manda('ana', 'd1', { visitaProgramada: v1, urgencia: 'baja', mantProgramado: v1 }); t('visitas: programa la suya, y nada más', igual(Object.keys(w.celda('d1')), ['visitaProgramada']) && w.celda('d1').visitaProgramada.email === 'ana@prueba.test', w.celda('d1'));
  w.manda('ext', 'd1', { visitaProgramada: prog('ext@prueba.test') }); w.manda('ext', 'd1', { visitaProgramada: null }); w.manda('ext', 'd1', { dmgStatus: 'resuelto' });
  t('visitas: la de otra persona no se quita, no se pisa ni se marca resuelta', w.celda('d1').visitaProgramada.email === 'ana@prueba.test' && !w.celda('d1').dmgStatus, w.celda('d1'));
  w.manda('ana', 'd1', { dmgStatus: 'proceso' }); t('visitas: la suya solo pasa a resuelto', !w.celda('d1').dmgStatus);
  w.manda('ana', 'd1', { dmgStatus: 'resuelto' }); t('  y la marca resuelta', w.celda('d1').dmgStatus === 'resuelto');
  const w2 = M(v); w2.manda('ana', 'd1', { visitaProgramada: v1 }); w2.manda('ana', 'd1', { visitaProgramada: null }); t('  o la quita', igual(w2.celda('d1'), {}));
  const w3 = M(v); w3.manda('ana', 'l2', { visitaProgramada: v1 }); t('  y solo en un daño', igual(w3.celda('l2'), {})); }

/* 3. Quién recibe qué */
const LLAVES = Object.keys(TODO), ve = (w, q, id) => { const r = w.rep(q, id); return r && LLAVES.filter(k => r[k] !== undefined).sort(); }, D = { d1: SEG, l1: SEG, l2: SEG };
const uno = (w, q, id) => (w.pide(q, { action: 'getReport', id }).data || {}).report;
for (const q of ['jefa', 'marcado', 'segundo', 'robot']) { const w = M({ seg: D }); t(q + ' recibe el seguimiento completo', ['d1', 'l1', 'l2'].every(id => { const r = w.rep(q, id); return r && Object.keys(SEG).every(k => igual(r[k], SEG[k])); }), ve(w, q, 'd1')); }
{ const suyo = ['dmgStatus', 'qaAclaracion', 'qaDuda', 'vendorId'], w = M({ seg: Object.assign({}, D, { l2: Object.assign({}, SEG, { vendorId: 'v4' }) }) });
  t('ana recibe lo suyo, sin urgencia, notas internas ni el mantenimiento de otra persona', igual(ve(w, 'ana', 'd1'), suyo) && igual(ve(w, 'ana', 'l1'), suyo), ve(w, 'ana', 'd1'));
  t('  y nada de lo ajeno', igual(ve(w, 'ana', 'l2') || [], []), ve(w, 'ana', 'l2'));
  t('ext recibe el mantenimiento que es suyo', igual(ve(w, 'ext', 'd1'), ['dmgStatus', 'mantProgramado']) && w.rep('ext', 'd1').mantProgramado.nota === 'nota del trabajo', ve(w, 'ext', 'd1'));
  for (const q of ['nadie', 'otraapp', 'baja', '']) { const r = w.lee(q), todo = w.lee(q, { light: 0 }), uno = w.pide(q, { action: 'getReport', id: 'd1' });
    t((q || 'sin sesión') + ': nada del seguimiento, en ninguna lectura', ![r, todo, uno].some(x => /nota interna|nota al proveedor|nota del trabajo|"urgencia"|"dmgStatus"|"qaDuda"/.test(JSON.stringify(x))), r); }
  const u = w.pide('ana', { action: 'getReport', id: 'd1' }).data.report; t('un reporte solo sigue la misma regla', !!u && !u.urgencia && !u.dmgComments && !u.mantProgramado && u.qaAclaracion === 'respuesta', u);
  const c = w.lee('ana', { light: 0 }).data.reports.find(r => r.id === 'd1'); t('  y la lectura completa', !c.urgencia && !c.dmgComments && !c.mantProgramado && c.qaAclaracion === 'respuesta', c);
  w.lee('jefa'); t('  también después de que la leyó quien administra', !w.rep('ana', 'd1').urgencia); }
{ const w = M({ seg: D }), sin = Object.keys(SEG).filter(k => k !== 'provComments').sort(), leen = q => [w.lee(q), w.lee(q, { light: 0 }), w.pide(q, { action: 'getReport', id: 'd1' }), w.pide(q, { action: 'getReport', id: 'l2' })];
  t('eva (supervisión) recibe el seguimiento, menos las notas al proveedor', ['d1', 'l1', 'l2'].every(id => igual(ve(w, 'eva', id), sin)) && sin.every(k => igual(uno(w, 'eva', 'd1')[k], SEG[k])), ve(w, 'eva', 'd1'));
  t('las notas al proveedor no le llegan a la persona del reporte ni a supervisión, en getAll y getReport', ['ana', 'eva', 'ext'].every(q => leen(q).every(x => x.ok && !/provComments|nota al proveedor/.test(JSON.stringify(x)))) && leen('jefa').concat(leen('segundo')).every(x => /nota al proveedor/.test(JSON.stringify(x))));
  w.manda('eva', 'd1', { urgencia: 'baja' }); t('  y al guardar sin ellas se conservan', w.celda('d1').urgencia === 'baja' && igual(w.celda('d1').provComments, SEG.provComments), w.celda('d1')); }
{ const w = M({ seg: { l2: {}, d1: { dmgStatus: 'proceso', urgencia: 'alta', mantProgramado: prog('eva@prueba.test'), dmgComments: SEG.dmgComments } }, visitas: ['v5'] }), r = w.rep('ext', 'd1');
  t('quien puede hacer visitas ve si el daño sigue abierto y el día, sin de quién es', igual(ve(w, 'ext', 'd1'), ['dmgStatus', 'mantProgramado']) && igual(r.mantProgramado, { fecha: OTRO }), r); }

/* 4. Dos a la vez: un candado estricto, que solo lo tiene uno y se pide por objeto, como el de Apps Script */
const estricto = w => { const e = { de: null, pasos: [] }; w.cx.LockService = { getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }), getScriptLock: () => { const yo = {}; return { hasLock: () => e.de === yo, tryLock: () => (!e.de || e.de === yo ? ((e.de = yo), true) : false), waitLock() { if (!this.tryLock()) throw new Error('ocupado'); }, releaseLock: () => { if (e.de === yo) e.de = null; } }; } }; return e; };
const OF = { id: 'of_prueba', fecha: OTRO, danos: [{ id: 'd1' }] }, V = { email: 'ext@prueba.test', name: 'Externo' };
{ const w = M(), e = estricto(w), escribe = w.cx.segEscribir_; let conTurno = true, choque = '';
  w.cx.segEscribir_ = function (sh, fila, cambia) { conTurno = conTurno && !!e.de; return escribe(sh, fila, function (antes) { if (!choque) { choque = '-'; try { w.cx.mantMarcarDanos_(OF, V); choque = 'entró'; } catch (x) { choque = x.message; } } return cambia(antes); }); };
  const r = w.manda('jefa', 'd1', { dmgStatus: 'proceso', dmgComments: [nota('c1', 'uno')] });
  t('mientras uno lee y escribe la celda, el otro espera su turno', choque === 'ocupado' && conTurno && r.ok && r.data.saved, [choque, r]);
  w.cx.mantMarcarDanos_(OF, V); t('  y al entrar suma lo suyo sin perder lo primero', w.celda('d1').dmgStatus === 'proceso' && w.celda('d1').mantProgramado.oferta === 'of_prueba' && w.celda('d1').dmgComments.length === 1 && !e.de, w.celda('d1'));
  w.manda('segundo', 'd1', { urgencia: 'alta', dmgComments: [nota('c2', 'dos')] });
  t('una pantalla que cargó antes no borra lo que no conocía', w.celda('d1').mantProgramado && w.celda('d1').dmgStatus === 'proceso' && igual(w.celda('d1').dmgComments.map(c => c.id), ['c1', 'c2']), w.celda('d1')); }
{ const w = M({ seg: { d1: { urgencia: 'alta' } } }), e = estricto(w); e.de = {}; const r = w.manda('jefa', 'd1', { urgencia: 'baja', descripcion: 'z' });
  t('sin turno, el reporte queda, el seguimiento no se toca y se dice para reintentar', r.ok === false && w.celda('d1').urgencia === 'alta' && w.fila('d1')[w.cx.COLS.indexOf('descripcion')] === 'z', r);
  const r2 = w.manda('jefa', 'd1', { descripcion: 'zz' }); t('  uno sin seguimiento se guarda como siempre', r2.ok === true && r2.data.saved === true, r2); }

/* 5. Largos */
{ const w = M(), largo = 'a'.repeat(5000); w.manda('robot', 'd1', { dmgComments: [nota('c1', largo, { autor: largo, fecha: largo, rol: largo })], mantProgramado: Object.assign(prog('ext@prueba.test'), { nota: largo, nombre: largo }), qaDuda: largo });
  const c = w.celda('d1'); t('una nota, su autor y un texto largo se recortan', c.dmgComments[0].texto.length === w.cx.SEG_TEXTO_ && c.dmgComments[0].autor.length === 80 && c.mantProgramado.nota.length === w.cx.SEG_TEXTO_ && c.qaDuda.length === w.cx.SEG_TEXTO_);
  for (let i = 0; i < 12; i++) ['dmgComments', 'provComments'].forEach(k => w.manda('jefa', 'd1', { [k]: Array.from({ length: 9 }, (_, n) => nota(k[0] + i + '_' + n, '"'.repeat(5000))) }));
  const f = w.fila('d1')[29], d = w.celda('d1'); t('muchas notas caben siempre en la celda: quedan las más nuevas', f.length <= w.cx.SEG_CELDA_ && d.dmgComments.length <= w.cx.SEG_NOTAS_ && d.dmgComments.at(-1).id === 'd11_8' && d.mantProgramado.fecha === OTRO, [f.length, d.dmgComments.length, d.provComments.length]);
  const w2 = M(); w2.manda('jefa', 'd1', { dmgComments: [{ id: '<b>', texto: 'x' }, { texto: 'x' }, 'x', nota('c2', 'sirve')] }); t('una nota sin número o sin forma no entra', igual(w2.celda('d1').dmgComments.map(c => c.id), ['c2']), w2.celda('d1')); }

process.exit(fallo);
