/* ═══ HISTORIAL DE PAGOS: GUARDAR SIN PISAR (26-nov-2026) ═══════════════════════════════════════════════════════
   Qué pasó: el 26-nov se pagaron cinco lotes a las 7:02–7:12 y cada uno quedó en el Sheet con su comprobante. A las
   8:47 se pagó desde una pantalla de Epi que tenía el historial de antes de las 7:00: el app mandó su lista entera
   («pagos», «pagos_2»…) y esa lista reemplazó a la del Sheet. Los cinco comprobantes de las 7:00 desaparecieron y sus
   folios (CP-2026-0229 a 0233) se volvieron a usar con otras personas; a las 8:56 pasó lo mismo con otro más.
   Desde ahora el historial se guarda aquí, de una vez y con el candado del script:
     · Lo que ya está en el Sheet y no llega en la lista se CONSERVA (lo guardó otro teléfono u otra pestaña). Solo se
       quita lo que el app pide quitar a propósito («borrar»: recalcular un comprobante de planilla) o lo anulado.
     · Un comprobante nuevo cuyo folio ya tiene otro comprobante guardado recibe el siguiente folio libre: el que ya
       estaba guardado conserva el suyo.
     · El soporte de la transferencia que ya está guardado no se pierde porque una pantalla vieja no lo traiga; solo se
       quita si el app lo pide («quitarSoporte»).
     · Un trabajo va en un solo comprobante: uno nuevo con un trabajo que ya está en otro no anulado no se guarda, y la
       respuesta lo dice («descartados» y «motivo»); el detalle, en pggRepetidos_. Volver a mandar uno que ya está sigue bien. Revisión: .github/un-comprobante.js
   El app recibe lo que cambió (recuperados, folios nuevos, soportes) y lo pone en su pantalla.
   saveConfig ya no acepta «pagos», «pagos_N» ni «pagos_n» desde el app: una pantalla con la versión vieja recibe
   «recarga Epi» y no pisa nada (su copia queda en ese navegador y vuelve sola al recargar).
   ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var PGG_RX_ = /^pagos(_\d+)?$/;
var PGG_SHARD_MAX_ = 40000;   // igual que PG_SHARD_MAX en app.jsx: una celda aguanta 50.000 caracteres
var PGG_RX_FOLIO_ = /^CP-(\d{4})-(\d+)$/;

/* La llave de un comprobante: planilla por persona y período; los demás por id; los muy viejos sin id, por folio. */
function pggClave_(p) {
  if (!p || typeof p !== 'object') return '';
  if (p.nomKey) return 'nom:' + p.nomKey;
  if (p.id != null && p.id !== '') return 'id:' + p.id;
  return p.folio ? 'f:' + p.folio : '';
}
function pggLista_(raw) {
  if (raw === '' || raw === null || raw === undefined) return [];
  if (Array.isArray(raw)) return raw;
  try { var a = JSON.parse(String(raw)); return Array.isArray(a) ? a : null; } catch (e) { return null; }
}
/* Nunca se guarda el base64 de un soporte en la celda (desborda): queda el nombre, el tipo y la URL de Drive. */
function pggLean_(p) {
  if (p && p.soporte && p.soporte.data && String(p.soporte.data).indexOf('data:') === 0) {
    var s = { name: p.soporte.name, type: p.soporte.type }; if (p.soporte.url) s.url = p.soporte.url;
    return Object.assign({}, p, { soporte: s });
  }
  return p;
}
function pggShards_(lista) {
  var shards = [], cur = [];
  lista.forEach(function (p) {
    cur.push(p);
    if (JSON.stringify(cur).length > PGG_SHARD_MAX_ && cur.length > 1) { cur.pop(); shards.push(cur); cur = [p]; }
  });
  if (cur.length || !shards.length) shards.push(cur);
  return shards;
}
function pggIdx_(key) { var m = /_(\d+)$/.exec(key); return m ? Number(m[1]) : 1; }

/* Los trabajos de un comprobante. Los de planilla no llevan repId. */
function pggTrabajos_(p) {
  var ids = [];
  ((p && p.tecnicos) || []).forEach(function (t) { ((t && t.trabajos) || []).forEach(function (w) {
    var id = w && w.repId != null ? String(w.repId).trim().replace(/\.0+$/, '') : ''; if (id) ids.push(id);
  }); });
  return ids;
}
/* Los comprobantes nuevos que traen un trabajo que ya está en otro: guardado y no anulado, o que llega en este mismo pedido
   (vale el primero que se hizo). Lo que se quita en este pedido no cuenta.
     · Uno de o.porPagar (la pantalla marca sus trabajos como pagados cuando esto contesta): con uno repetido no entra.
     · Los demás llegan con sus trabajos ya pagados (una pantalla de antes, uno rescatado): no entra si todos están en otro;
       si es una parte, entra y se anota, para que ninguno quede pagado sin comprobante.
   Puro. Devuelve { no: { llave: 1 }, ids, trabajos, dobles, parte: [{ folio, n }] }. */
function pggRepetidos_(entrantes, guardados, o) {
  var quita = {}, ya = {}, en = {}, pide = {}, r = { no: {}, ids: [], trabajos: 0, dobles: 0, parte: [] }, anul = o.anulados || {}, malos = {}, dobles = {};
  (o.borrar || []).forEach(function (id) { if (id != null) quita[String(id)] = 1; });
  (Array.isArray(o.porPagar) ? o.porPagar : []).forEach(function (id) { pide[String(id)] = 1; });
  guardados.forEach(function (p) {
    ya[pggClave_(p)] = 1; if (p.id != null && (quita[String(p.id)] || anul[String(p.id)])) return;
    pggTrabajos_(p).forEach(function (t) { en[t] = 1; });
  });
  entrantes.filter(function (p) { var k = pggClave_(p); return k && !ya[k] && !(p.id != null && anul[String(p.id)]); })
    .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); }).forEach(function (p) {
      var k = pggClave_(p), suyos = {}, dos = {}; if (ya[k]) return; ya[k] = 1;
      pggTrabajos_(p).forEach(function (t) { if (suyos[t]) dos[t] = 1; suyos[t] = 1; });
      var todos = Object.keys(suyos), rep = todos.filter(function (t) { return en[t]; }), dob = Object.keys(dos).filter(function (t) { return !en[t]; });
      if (pide[String(p.id)] ? rep.length || dob.length : todos.length && rep.length === todos.length) {
        r.no[k] = 1; r.ids.push(String(p.id != null ? p.id : p.folio));
        rep.forEach(function (t) { malos[t] = 1; }); dob.forEach(function (t) { dobles[t] = 1; }); return;
      }
      if (rep.length || dob.length) r.parte.push({ folio: p.folio, n: rep.length + dob.length });
      todos.forEach(function (t) { en[t] = 1; });
    });
  r.trabajos = Object.keys(malos).length; r.dobles = Object.keys(dobles).length; return r;
}
function pggRepetidosDice_(n, dobles) {
  return [n && (n === 1 ? 'Ese trabajo ya está pagado en otro comprobante (1 trabajo).' : 'Esos trabajos ya están pagados en otro comprobante (' + n + ' trabajos).'),
    dobles && (dobles === 1 ? 'Un trabajo sale dos veces en el mismo comprobante.' : dobles + ' trabajos salen dos veces en el mismo comprobante.'),
    'El comprobante nuevo no se guardó. Actualiza la página para ver cómo quedó.'].filter(Boolean).join(' ');
}

/* Une la lista que llega con la guardada. Puro (sin hojas): lo usa pggGuardar_ y se puede probar solo.
   o: { borrar: [ids], quitarSoporte: [ids], extra: [comprobantes que se agregan como nuevos], anulados: {id:1},
        foliosAnulados: [folios] }. Devuelve { lista, recuperados, renumerados, soportes }. */
function pggUnir_(entrantes, guardados, o) {
  o = o || {};
  var borrar = {}, quitarSop = {}, anul = o.anulados || {};
  (o.borrar || []).forEach(function (id) { if (id != null) borrar[String(id)] = 1; });
  (o.quitarSoporte || []).forEach(function (id) { if (id != null) quitarSop[String(id)] = 1; });
  var esAnulado = function (p) { return p && p.id != null && anul[String(p.id)]; };
  var porClave = {};
  guardados.forEach(function (p) { var k = pggClave_(p); if (k && !porClave[k]) porClave[k] = p; });

  var out = [], vistos = {}, soportes = [], recuperados = [];
  (entrantes || []).forEach(function (p) {
    var k = pggClave_(p); if (!k || vistos[k] || esAnulado(p)) return;
    vistos[k] = 1;
    var g = porClave[k];
    if (g && g.soporte && !p.soporte && !(p.id != null && quitarSop[String(p.id)])) {
      p = Object.assign({}, p, { soporte: g.soporte });
      soportes.push({ id: p.id, soporte: g.soporte });
    }
    out.push(pggLean_(p));
  });
  guardados.forEach(function (p) {
    var k = pggClave_(p); if (!k || vistos[k] || esAnulado(p)) return;
    vistos[k] = 1;
    if (p.id != null && borrar[String(p.id)]) return;
    out.push(p); recuperados.push(p);
  });
  var extra = (o.extra || []).slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  extra.forEach(function (p) { var k = pggClave_(p); if (!k || vistos[k] || esAnulado(p)) return; vistos[k] = 1; out.push(pggLean_(p)); });

  /* Folios: el comprobante que ya estaba guardado conserva el suyo; el nuevo que lo repite recibe el siguiente libre. */
  var max = {}, dueno = {};
  var cuenta = function (f) { var m = PGG_RX_FOLIO_.exec(String(f || '')); if (m) max[m[1]] = Math.max(max[m[1]] || 0, Number(m[2])); };
  out.forEach(function (p) { cuenta(p.folio); });
  (o.foliosAnulados || []).forEach(cuenta);
  guardados.forEach(function (p) { var k = pggClave_(p); if (p.folio && !dueno[p.folio] && k) dueno[p.folio] = k; });
  var renumerados = [];
  out.slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); }).forEach(function (p) {
    var f = String(p.folio || ''), m = PGG_RX_FOLIO_.exec(f), k = pggClave_(p);
    if (!m) return;
    if (!dueno[f]) { dueno[f] = k; return; }
    if (dueno[f] === k) return;
    max[m[1]] = (max[m[1]] || 0) + 1;
    var nuevo = 'CP-' + m[1] + '-' + String(max[m[1]]).padStart(4, '0');
    dueno[nuevo] = k;
    renumerados.push({ id: p.id, de: f, a: nuevo });
    var i = out.indexOf(p);
    out[i] = Object.assign({}, p, { folio: nuevo, folioRepetido: f });
  });
  out.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  return { lista: out, recuperados: recuperados, renumerados: renumerados, soportes: soportes };
}

/* Guarda el historial completo (acción «guardarPagos» del app). lista = el historial que tiene el app. */
function pggGuardar_(lista, o) {
  o = o || {};
  if (!Array.isArray(lista)) throw new Error('Guardado bloqueado: el historial de pagos debe ser una lista. No se tocó la hoja.');
  lista = epiConEnlaces_(lista);   // el soporte, solo con una dirección que se puede abrir (enlaces.js)
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Config');
    if (!sheet) throw new Error('No existe la hoja Config.');
    var data = sheet.getDataRange().getValues();
    var campos = [], anul = {}, folAnul = [], filaN = -1;
    for (var i = 0; i < data.length; i++) {
      var k = String(data[i][0] || '');
      if (PGG_RX_.test(k)) {
        var l = pggLista_(data[i][1]);
        if (l === null) throw new Error('La celda «' + k + '» no es una lista: no se tocó el historial.');
        campos.push({ key: k, fila: i, lista: l, raw: String(data[i][1] == null ? '' : data[i][1]) });
      } else if (k === 'pagos_anulados') {
        (pggLista_(data[i][1]) || []).forEach(function (p) { if (p && p.id != null) anul[String(p.id)] = 1; if (p && p.folio) folAnul.push(String(p.folio)); });
      } else if (k === 'pagos_n') filaN = i;
    }
    campos.sort(function (a, b) { return pggIdx_(a.key) - pggIdx_(b.key); });
    var guardados = [];
    campos.forEach(function (c) { guardados = guardados.concat(c.lista.filter(function (p) { return p && typeof p === 'object'; })); });

    /* Lo que ya está guardado no lo cambia una pantalla que no lo recibió completo (parcial, lecturas.js), ni un comprobante de
       planilla que se generó otra vez sin haber visto el de la hoja (misma llave, otro id). Uno recortado (_r) nunca entra. */
    var ya = {}; guardados.forEach(function (g) { var k = pggClave_(g); if (k && !ya[k]) ya[k] = g; });
    lista = lista.filter(function (p) { if (p && p._r) return false; var g = ya[pggClave_(p)]; return !g || (!o.parcial && !(p.nomKey && String(g.id) !== String(p.id))); });
    var rep = pggRepetidos_(lista, guardados, { borrar: o.borrar, anulados: anul, porPagar: o.porPagar });
    if (rep.ids.length) lista = lista.filter(function (p) { return !rep.no[pggClave_(p)]; });
    var rev = o.revisa ? o.revisa(lista, ya) : { lista: lista, marcados: [] }; lista = rev.lista;   // montos contra reporte y tarifa (dinero.js)
    var r = pggUnir_(lista, guardados, { borrar: o.borrar, quitarSoporte: o.quitarSoporte, extra: o.extra, anulados: anul, foliosAnulados: folAnul });
    var shards = pggShards_(r.lista), porKey = {};
    shards.forEach(function (sh, n) { porKey[n === 0 ? 'pagos' : 'pagos_' + (n + 1)] = JSON.stringify(sh); });
    campos.forEach(function (c) { if (!(c.key in porKey)) porKey[c.key] = '[]'; });   // campos que sobran: vacíos
    var existe = {}; campos.forEach(function (c) { existe[c.key] = c; });
    Object.keys(porKey).sort(function (a, b) { return pggIdx_(a) - pggIdx_(b); }).forEach(function (key) {
      var val = porKey[key], c = existe[key];
      if (c) {
        if (c.raw === val) return;
        if (c.raw !== '' && c.raw !== '[]') cfgHistGuardar_(key, c.raw);   // copia de lo anterior (Config_historial)
        sheet.getRange(c.fila + 1, 2).setValue(hojaTexto_(val));
      } else if (val !== '[]') sheet.appendRow([key, hojaTexto_(val)]);
    });
    if (filaN >= 0) { if (Number(data[filaN][1]) !== shards.length) sheet.getRange(filaN + 1, 2).setValue(shards.length); }
    else sheet.appendRow(['pagos_n', shards.length]);
    cacheBump_();
    var falto = o.parcial ? 0 : r.recuperados.length;   // parcial: esa pantalla no recibe todo el historial (lecturas.js)
    if (falto || r.renumerados.length) {
      try {
        bitLog_('pagos', 'Historial de pagos: se conservaron ' + falto + ' comprobante(s) que esta pantalla no tenía' +
          (r.renumerados.length ? ' · folio repetido cambiado: ' + r.renumerados.map(function (x) { return x.de + ' → ' + x.a; }).join(', ') : ''), 'servidor');
      } catch (e) { }
    }
    if (rep.parte.length) bitLog_('pagos', 'Para revisar: comprobante con trabajos que ya estaban en otro · ' + rep.parte.map(function (x) { return x.folio + ' (' + x.n + ')'; }).join(', '), 'servidor');
    var fin = { guardado: true, n: r.lista.length, recuperados: r.recuperados, renumerados: r.renumerados, soportes: r.soportes, revisar: o.parcial ? undefined : rev.marcados, ya: o.parcial ? ya : undefined };   // ya: solo para epiPagosDe_; revisar: solo a quien recibe todo el historial
    if (rep.ids.length) { fin.guardado = false; fin.descartados = rep.ids; fin.motivo = pggRepetidosDice_(rep.trabajos, rep.dobles); }
    SpreadsheetApp.flush();   // antes de soltar el candado: quien sigue lee esto ya escrito
    return fin;
  } finally { lock.releaseLock(); }
}

/* ═══ DEVOLVER AL HISTORIAL LOS COMPROBANTES DEL 26-NOV (una sola vez) ═════════════════════════════════════════
   Los seis comprobantes que se perdieron el 26-nov (ver arriba) siguen enteros en «Config_historial» (la copia que se
   guarda antes de cada sobrescritura). Sus trabajos siguen pagados en Reportes y no están en ningún otro comprobante.
   Se devuelven tal cual (montos, descuentos, trabajos y soporte); como sus folios ya los usan los comprobantes de las
   8:47–9:40, reciben folios nuevos (el siguiente libre) y guardan el de antes en «folioOriginal». No envía nada a nadie.
   Corre sola una vez desde getConfig (propiedad EPI_PAGOS_RESTAURADOS_20261126); también a mano: restaurarPagos20261126(). */
var PGR26_PROP_ = 'EPI_PAGOS_RESTAURADOS_20261126';
var PGR26_IDS_ = ['pg_1795698153150_750', 'pg_1795698319139_880', 'pg_1795698513308_733',
                  'pg_1795698631529_354', 'pg_1795698750309_175', 'pg_1795704884869_327'];

function restaurarPagos20261126() { var r = pggRestaurar26_(true); Logger.log(JSON.stringify(r, null, 2)); return r; }

/* Busca cada id en las copias de «pagos*» de Config_historial (la más nueva primero). */
function pggDeHistorial_(ids) {
  var h = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(CFG_HIST_HOJA_);
  if (!h || h.getLastRow() < 2) return {};
  var filas = h.getRange(2, 1, h.getLastRow() - 1, 5).getValues(), grupos = {}, orden = [];
  filas.forEach(function (f) {
    if (!PGG_RX_.test(String(f[1]))) return;
    var fecha = (f[0] instanceof Date) ? f[0].getTime() : String(f[0]);
    var g = fecha + '|' + f[1];
    if (!grupos[g]) { grupos[g] = { partes: Number(f[3]) || 1, trozos: {} }; orden.push(g); }
    grupos[g].trozos[Number(f[2]) || 1] = String(f[4]).replace(/^'/, '');
  });
  var buscar = {}, hallados = {};
  ids.forEach(function (id) { buscar[id] = 1; });
  for (var i = orden.length - 1; i >= 0; i--) {
    var v = grupos[orden[i]], txt = '';
    for (var k = 1; k <= v.partes; k++) txt += (v.trozos[k] || '');
    var lista = null; try { lista = JSON.parse(txt); } catch (e) { continue; }
    if (!Array.isArray(lista)) continue;
    lista.forEach(function (p) { if (p && p.id != null && buscar[p.id] && !hallados[p.id]) hallados[p.id] = p; });
    if (Object.keys(hallados).length === ids.length) break;
  }
  return hallados;
}

function pggRestaurar26_(aMano) {
  var P = PropertiesService.getScriptProperties();
  if (!aMano && P.getProperty(PGR26_PROP_)) return { ok: true, ya: true };
  if (!aMano && Date.now() - Number(P.getProperty('EPI_PAGOS_RESTAURAR_INTENTO') || 0) < 600000) return { ok: false, espera: true };
  P.setProperty('EPI_PAGOS_RESTAURAR_INTENTO', String(Date.now()));
  try {
    var hallados = pggDeHistorial_(PGR26_IDS_), ids = Object.keys(hallados);
    if (!ids.length) { P.setProperty(PGR26_PROP_, 'sin copias · ' + new Date().toISOString()); return { ok: false, error: 'No están en Config_historial.' }; }
    var hoy = new Date().toISOString();
    var extra = ids.map(function (id) { var p = hallados[id]; return Object.assign({}, p, { folioOriginal: p.folio, restaurado: hoy }); });
    var r = pggGuardar_([], { extra: extra });
    var res = { ok: true, devueltos: ids.length, faltan: PGR26_IDS_.length - ids.length, folios: r.renumerados.map(function (x) { return x.de + ' → ' + x.a; }) };
    P.setProperty(PGR26_PROP_, JSON.stringify(res).slice(0, 400) + ' · ' + hoy);
    try { bitLog_('pagos', 'Se devolvieron al historial ' + ids.length + ' comprobante(s) del 26-nov que una pantalla vieja había borrado (folios nuevos: ' + res.folios.join(', ') + '). No se envió nada.', 'Claude a pedido de Juan'); } catch (e) { }
    console.log('pggRestaurar26_: ' + JSON.stringify(res));
    return res;
  } catch (e) { console.error('pggRestaurar26_: ' + e); return { ok: false, error: String(e && e.message || e) }; }
}
