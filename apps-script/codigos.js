/* ═══ CÓDIGOS DE ACCESO: QUIÉN LOS RECIBE, QUIÉN LOS CAMBIA Y CÓMO SE PIDEN ═══════════════════
   El servidor decide quién recibe los códigos; la pantalla no es la defensa. Una sola función lo dice (codQuien_) y todo
   lo demás le pregunta a ella.
   · Los cambian (crear, cambiar, borrar): los administradores y el robot del Hub. Nadie más.
   · Los reciben: los administradores, el robot y quien tiene una ficha activa en el equipo de Epi. A los demás la
     respuesta les sale sin códigos: ni los de Configuración › Códigos, ni el de la propiedad, ni el de cada trabajo
     (tampoco en las versiones de la programación). Lo que salió sin código va marcado («__sin» en los códigos, «_sc» en
     una propiedad o un trabajo): si esa pantalla lo guarda de vuelta, el código guardado se conserva.
   · Un proveedor externo (quien no tiene una ficha «interno») recibe solo los códigos de sus trabajos; otro, por el botón
     y con el sí de un administrador.
   · Un trabajo es de alguien, para los códigos, si se lo asignó un administrador o el servidor. Lo que asigna otra
     pantalla (un intercambio, una ausencia) queda anotado y no da códigos por sí solo: ese se pide con el botón.
     La nota es por día (Propiedad EPI_COD_NOTA_<fecha>, un objeto) y dice, de cada propiedad de ese día, qué personas
     quedaron puestas sin un administrador. No depende de la fila: si el servidor reescribe la programación y la persona
     sigue en ese trabajo, la nota sigue valiendo, y si el trabajo cambia de día la nota va con él (codHereda_). Se anota antes de escribir la hoja, con el candado puesto, y se
     cuadra después con lo que quedó en la hoja (codTrasGuardar_). Deja de contar cuando un administrador pone a esa
     persona en ese trabajo, cuando el trabajo vuelve a quedar como estaba, cuando la persona ya no está en él o cuando
     pasa el día. Quien no es administrador solo cambia la ruta con fechas AAAA-MM-DD de verdad, hasta
     COD_AUTO_DIAS_ días adelante, y a nombre de alguien del equipo, y deja anotadas hasta COD_AUTO_POR_PERSONA_
     asignaciones por día. Un trabajo con otra forma de fecha nunca da códigos.
   · «Necesito un código» (pedirCodigo): para reemplazos y emergencias. Quien tiene ficha activa lo pide con un motivo y
     lo recibe al momento; queda en la Bitácora (quién, qué propiedad, motivo, hora) y sale aviso a los administradores
     por correo, como los demás avisos de Epi. El código nunca se escribe en la Bitácora ni en el correo. Un proveedor
     externo, y quien pasa del tope, espera el sí de un administrador (responderCodigo). Los pedidos en espera tienen
     tope por persona y por día; cuando se llena, el nuevo no entra y los que esperaban siguen ahí.
   · Cada quien, solo los códigos de sus trabajos: está escrito y APAGADO. Se enciende con la Propiedad del script
     EPI_CODIGOS_POR_TRABAJO = 1 y se apaga al instante borrándola. Mientras está apagado se mide (codigosMedicion)
     cuántas veces alguien habría quedado sin código; la medición se apaga con EPI_CODIGOS_MEDIR = 0.
   Los procesos del servidor (el correo de la ruta) leen con getConfig y codigosGuardados_: no pasan por aquí y siguen igual.
   Revisión: .github/codigos-permisos.js
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
var COD_MOTIVO_MIN_ = 8;      // letras del motivo: «para qué lo necesitas»
var COD_MOTIVO_MAX_ = 300;
var COD_TOPE_ = 6;            // pedidos por persona cada 6 horas; del séptimo en adelante espera el sí de un administrador
var COD_PEDIDOS_MAX_ = 20;    // pedidos del día que necesitan el sí: al llenarse, el nuevo no entra
var COD_ESPERA_FICHA_ = 3;    // de esos, por persona y día
var COD_AUTO_DIAS_ = 92;        // hasta cuántos días adelante cambia la ruta quien no es administrador
var COD_AUTO_POR_PERSONA_ = 60; // asignaciones que una misma persona puede dejar anotadas para un mismo día
var COD_AUTO_TOTAL_ = 300;      // y entre todos los días
var COD_NOTA_MAX_ = 8000;       // bytes de la nota de un día; si no cabe, ese día ninguna asignación cuenta
var COD_PROP_MAX_ = 8500;       // bytes que caben en una Propiedad del script, con margen
var COD_PASO_ = null;           // en esta corrida: lo que se anotó antes de guardar, para cuadrarlo después
var COD_CANDADO_ = null;        // en esta corrida: el candado que se tomó al anotar
var COD_H_ = Object.create(null);              // huellas ya calculadas

function codProp_(k) { try { return String(PropertiesService.getScriptProperties().getProperty(k) || ""); } catch (e) { return ""; } }
function codPorTrabajo_() { return codProp_("EPI_CODIGOS_POR_TRABAJO") === "1"; }
function codMide_() { return codProp_("EPI_CODIGOS_MEDIR") !== "0"; }
function codHoy_() { return Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"); }

/* LA función: qué puede hacer con los códigos quien llama.
   cambia: crear, cambiar y borrar · recibe: "todos", "suyos" (los de sus trabajos) o "ninguno" · fichas: sus fichas activas.
   Sus fichas son las de su correo. La de un correo anterior o de avisos vale solo si la sesión trae permiso de Epi y ese
   correo no es hoy el de otra ficha, activa o de baja. Externo es quien no tiene ninguna ficha «interno», igual que en la pantalla. */
function codQuien_(p, ses, lista) {
  var L = epiLector_(p, ses, lista), admin = L.nivel >= 3, conPermiso = !!(ses && epiRol_(ses)), m = L.correo || "";
  var fichas = L.propias.length ? L.propias : conPermiso && m && !lista.some(function (v) { return v && epiCorreo_(v.email) === m; }) ? L.otras : [];
  var externo = !admin && fichas.length > 0 && !fichas.some(function (v) { return v.tipo === "interno"; });
  return {
    nivel: L.nivel, cambia: admin, fichas: fichas, correo: m, conPermiso: conPermiso, externo: externo,
    recibe: admin ? "todos" : !fichas.length ? "ninguno" : externo || codPorTrabajo_() ? "suyos" : "todos"
  };
}
/* Para la pantalla: va junto a «yo», como «codigosYo». Solo dice qué puede; no lleva ningún código. */
function codYo_(p, ses, lista) {
  var q = codQuien_(p, ses, lista), ids = {}, hoy = codHoy_(); q.fichas.forEach(function (v) { ids[String(v.id)] = 1; });
  var n = q.fichas.length ? codPedidosLee_().filter(function (x) { return x && x.fecha === hoy && ids[String(x.ficha)] === 1; }).length : 0;
  return { recibe: q.recibe, cambia: q.cambia, pide: q.fichas.length > 0, externo: q.externo, pedidos: n };   // pedidos: cuántos suyos hay hoy, para que la pantalla los muestre
}

/* Una copia sin las llaves que no son datos. Lo que llega de internet nunca se copia con Object.assign. */
function codCopia_(x) {
  var o = {}; Object.keys(x).forEach(function (k) { if (!/^(__proto__|constructor|prototype|_sc)$/.test(k)) o[k] = x[k]; }); return o;
}
function codHuella_(t) {
  t = String(t); if (COD_H_[t]) return COD_H_[t];
  return (COD_H_[t] = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)).slice(0, 8));
}
function codPesa_(t) { try { return Utilities.newBlob(String(t)).getBytes().length; } catch (e) { return String(t).length * 4; } }
function codFilaId_(s) { return String(s.id || (String(s.fecha || "").slice(0, 10) + "|" + (s.propiedad || "") + "|" + (s.tipo || ""))); }
/* Una fecha AAAA-MM-DD que existe en el calendario; si no, "". Un trabajo con otra forma de fecha nunca da códigos. */
function codFecha_(x) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof x === "string" ? x : ""); if (!m) return "";
  var a = +m[1], mes = +m[2], d = +m[3], t = new Date(Date.UTC(a, mes - 1, d));
  return a >= 2000 && a <= 2100 && t.getUTCFullYear() === a && t.getUTCMonth() === mes - 1 && t.getUTCDate() === d ? m[0] : "";
}
function codCorreo_(e) { return String(e == null ? "" : e).replace(/\s+/g, "").toLowerCase(); }
function codPersona_(s) { return { id: String(s.vendorId == null ? "" : s.vendorId).trim(), em: codCorreo_(s.vendorEmail) }; }
/* Las fichas del equipo por su número y por cada uno de sus correos, con la misma regla que codEsDe_. */
function codIndice_(lista) {
  var id = Object.create(null), em = Object.create(null);
  (Array.isArray(lista) ? lista : []).forEach(function (v) {
    if (!v || typeof v !== "object") return;
    var vid = String(v.id == null ? "" : v.id).trim(); if (vid) (id[vid] = id[vid] || []).push(vid);
    [v.email, v.notifEmail].concat(v.prevEmails || []).forEach(function (e) { e = codCorreo_(e); if (e) (em[e] = em[e] || []).push(vid); });
  });
  return { id: id, em: em };
}
/* Las personas de un trabajo, como huellas: la ficha (o las fichas) a la que llevan el número y el correo de la fila. */
function codTokens_(s, I) {
  var per = codPersona_(s), t = {};
  ((per.id && I.id[per.id]) || []).concat((per.em && I.em[per.em]) || []).forEach(function (f) { t[codHuella_("f|" + f)] = 1; });
  return Object.keys(t);
}
function codTrabajo_(s) { return codHuella_("p|" + normProp_(s.propiedad)); }
function codTiene_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
/* { fecha: { propiedad: { persona: 1 } } } de los trabajos de ayer en adelante. */
function codMapa_(filas, I, ayer) {
  var m = Object.create(null);
  (Array.isArray(filas) ? filas : []).forEach(function (s) {
    if (!s || typeof s !== "object") return;
    var d = codFecha_(s.fecha); if (!d || d < ayer) return;
    var t = codTokens_(s, I); if (!t.length) return;
    var dia = m[d] = m[d] || Object.create(null), j = codTrabajo_(s), tr = dia[j] = dia[j] || Object.create(null);
    t.forEach(function (x) { tr[x] = 1; });
  });
  return m;
}
function codDe_(m, d, j) { return m[d] && m[d][j] ? Object.keys(m[d][j]).sort() : []; }
function codSin_(a, b) { return a.filter(function (x) { return b.indexOf(x) < 0; }); }
function codEntrada_() { return { n: {}, o: {}, h: "" }; }
/* La nota de un día: { propiedad: { n: { persona puesta sin un administrador: quién la puso }, o: { persona que estaba en
   firme y salió: quién la sacó }, h: cómo quedó el trabajo } }. Si no se puede leer o algo no tiene esa forma:
   { __todo: 1 }, y ese día ninguna asignación cuenta. */
function codNotaDe_(texto) {
  if (texto == null || texto === "") return {};
  var m; try { m = JSON.parse(texto); } catch (e) { m = null; }
  if (!m || typeof m !== "object" || Array.isArray(m)) return { __todo: 1 };
  var mapa = function (x) { return !!x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every(function (t) { return typeof x[t] === "string"; }); };
  var bien = Object.keys(m).every(function (j) { var e = m[j]; return j !== "__todo" && !!e && typeof e === "object" && !Array.isArray(e) && mapa(e.n) && mapa(e.o) && typeof e.h === "string"; });
  return bien ? m : { __todo: 1 };
}
/* Las notas, de una sola lectura y sin tocar nada: { fecha: nota }. Si no se pueden leer, null: nada cuenta. */
function codNotasVer_() {
  try {
    var todo = PropertiesService.getScriptProperties().getProperties(), m = {};
    Object.keys(todo).forEach(function (k) { var d = /^EPI_COD_NOTA_(.*)$/.exec(k); if (d && codFecha_(d[1])) m[d[1]] = codNotaDe_(todo[k]); });
    return m;
  } catch (e) { return null; }
}
function codHayNotas_() { return Object.keys(PropertiesService.getScriptProperties().getProperties()).some(function (k) { return /^EPI_COD_NOTA_/.test(k); }); }
/* Todas las notas de ayer en adelante, de una sola lectura. Las de días que ya pasaron se borran. Con el candado puesto. */
function codNotasTodas_(ayer) {
  var pr = PropertiesService.getScriptProperties(), todo = pr.getProperties(), m = {};
  Object.keys(todo).forEach(function (k) {
    var d = /^EPI_COD_NOTA_(.*)$/.exec(k); if (!d) return;
    if (!codFecha_(d[1]) || d[1] < ayer) { try { pr.deleteProperty(k); } catch (e) {} return; }
    m[d[1]] = codNotaDe_(todo[k]);
  });
  return m;
}
/* Guarda la nota de un día. Si ya no cabe, ese día ninguna asignación cuenta (los códigos se piden con el botón) y se
   avisa una vez: nunca frena el guardado de nadie. */
function codNotaGuarda_(d, dia) {
  var pr = PropertiesService.getScriptProperties(), k = "EPI_COD_NOTA_" + d;
  if (!Object.keys(dia).length) { pr.deleteProperty(k); return; }
  var texto = JSON.stringify(dia);
  if (!dia.__todo && codPesa_(texto) > COD_NOTA_MAX_) {
    texto = JSON.stringify({ __todo: 1 });
    try { bitLog_("error", "El " + d + " tiene demasiados cambios de ruta hechos sin un administrador. Ese día, los códigos de los proveedores externos se piden con «Necesito un código».", "Sistema · códigos"); } catch (e) {}
  }
  pr.setProperty(k, texto);
}
function codCandado_() {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { throw new Error("Epi está ocupado en este momento. Vuelve a intentarlo en un minuto. No se guardó nada."); }
  COD_CANDADO_ = lock;
}
function codSuelta_() { var l = COD_CANDADO_; COD_CANDADO_ = null; if (l) { try { l.releaseLock(); } catch (e) {} } }
/* ¿La asignación de este trabajo está en firme? No, si alguna de sus personas está anotada en esa propiedad y ese día.
   Un trabajo con una fecha que no es AAAA-MM-DD nunca lo está. notas: lo que dio codNotasVer_. */
function codEnFirme_(s, I, notas) {
  var d = codFecha_(s.fecha); if (!d || !notas) return false;
  if (!codTiene_(notas, d)) return true;
  var dia = notas[d]; if (!dia || dia.__todo) return false;
  var j = codTrabajo_(s); if (!codTiene_(dia, j)) return true;
  var n = dia[j].n; return !codTokens_(s, I).some(function (t) { return codTiene_(n, t); });
}
/* Después de guardar: se cuadra la nota con lo que quedó en la hoja, con el candado puesto. Quien ya no está en la hoja
   sale de la nota; quien quedó en la hoja, no estaba antes y no está anotado (la hoja pudo guardar un dato distinto de
   como llegó), se anota. Nunca rompe el guardado, y siempre suelta el candado. */
function codTrasGuardar_() {
  var paso = COD_PASO_; COD_PASO_ = null;
  try {
    if (!paso) return;
    codSuelta_();
    try { codCandado_(); } catch (e) { return; }   // lo anotado antes de guardar sigue valiendo
    var real = codMapa_(schedRead_(), paso.I, paso.ayer), notas = codNotasTodas_(paso.ayer), cambio = {};
    Object.keys(notas).forEach(function (d) {
      var dia = notas[d]; if (dia.__todo) return;
      Object.keys(dia).forEach(function (j) {
        var e = dia[j], hay = codDe_(real, d, j);
        Object.keys(e.n).forEach(function (t) { if (hay.indexOf(t) < 0) { delete e.n[t]; cambio[d] = 1; } });
      });
    });
    Object.keys(real).forEach(function (d) {
      var dia = notas[d] || {}; if (dia.__todo) return;
      Object.keys(real[d]).forEach(function (j) {
        var hay = codDe_(real, d, j), e = codTiene_(dia, j) ? dia[j] : null;
        var falta = codSin_(hay, codDe_(paso.antes, d, j)).filter(function (t) { return !e || (!codTiene_(e.n, t) && !codTiene_(e.o, t)); });
        if (falta.length) { e = dia[j] = e || codEntrada_(); falta.forEach(function (t) { e.n[t] = paso.aut; }); notas[d] = dia; cambio[d] = 1; }
        if (e && paso.toca[d + "|" + j]) { var h = codHuella_(hay.join(",")); if (e.h !== h) { e.h = h; cambio[d] = 1; } }
      });
    });
    Object.keys(notas).forEach(function (d) {   // donde ya nadie está sin un administrador, la nota se va
      var dia = notas[d]; if (dia.__todo) return;
      Object.keys(dia).forEach(function (j) { if (!Object.keys(dia[j].n).length) { delete dia[j]; cambio[d] = 1; } });
    });
    Object.keys(cambio).forEach(function (d) { codNotaGuarda_(d, notas[d]); });
  } catch (e) {
    try { Object.keys(paso.dias).forEach(function (d) { codNotaGuarda_(d, { __todo: 1 }); }); } catch (e2) {}
    try { bitLog_("error", "No se pudo cuadrar la nota de un cambio de ruta hecho sin un administrador: " + e + ". En esos días, los códigos de los proveedores externos se piden con «Necesito un código».", "Sistema · códigos"); } catch (e3) {}
  } finally { codSuelta_(); }
}
/* El servidor reescribe la programación y conserva a la persona de un trabajo que cambió de día o de propiedad: si esa
   persona estaba anotada en el trabajo de antes, queda anotada en el de ahora. Se llama antes de guardar. Nunca rompe. */
function codHereda_(antes, despues) {
  try {
    if (!codHayNotas_()) return;
    var hoy = codHoy_(), ayer = SCHED.shift(hoy, -1), I = codIndice_(epiVendors_()), viejas = Object.create(null), tomo = false;
    (Array.isArray(antes) ? antes : []).forEach(function (s) { if (s && typeof s === "object" && s.id) viejas[String(s.id)] = s; });
    try { codCandado_(); tomo = true; } catch (e) { return; }
    try {
      var notas = codNotasTodas_(ayer), leidas = {}, cambio = {};
      Object.keys(notas).forEach(function (d) { leidas[d] = notas[d]; });
      (Array.isArray(despues) ? despues : []).forEach(function (s) {
        var v = s && typeof s === "object" && s.id ? viejas[String(s.id)] : null; if (!v) return;
        var d = codFecha_(s.fecha), dv = codFecha_(v.fecha); if (!d || !dv || d < ayer) return;
        var j = codTrabajo_(s), jv = codTrabajo_(v); if (d === dv && j === jv) return;
        var antesT = codTokens_(v, I), dia = notas[dv], e = dia && !dia.__todo && codTiene_(dia, jv) ? dia[jv] : null;
        var van = codTokens_(s, I).filter(function (t) { return antesT.indexOf(t) >= 0 && ((dia && dia.__todo) || (e && codTiene_(e.n, t))); });
        if (!van.length) return;
        var nueva = notas[d] = notas[d] || {}; if (nueva.__todo) return;
        var en = nueva[j] = codTiene_(nueva, j) ? nueva[j] : codEntrada_();
        van.forEach(function (t) { if (!codTiene_(en.n, t)) { en.n[t] = "srv"; cambio[d] = 1; } });
      });
      Object.keys(cambio).forEach(function (d) { codNotaGuarda_(d, notas[d]); });
    } finally { if (tomo) codSuelta_(); }
  } catch (e) { console.warn("codHereda_: " + e); }
}

/* ¿Este trabajo es de esta persona? La misma regla que la pantalla (schedMatchesVendor): por ficha y, si no, por cualquiera de sus correos. */
function codEsDe_(s, fichas) {
  var sid = String(s.vendorId == null ? "" : s.vendorId).trim(), em = String(s.vendorEmail == null ? "" : s.vendorEmail).replace(/\s+/g, "").toLowerCase();
  return fichas.some(function (v) {
    var vid = String(v.id == null ? "" : v.id).trim(); if (sid && vid && sid === vid) return true;
    return !!em && [v.email, v.notifEmail].concat(v.prevEmails || []).some(function (e) { return String(e == null ? "" : e).replace(/\s+/g, "").toLowerCase() === em; });
  });
}
function codYaTuvo_(codigos, k) {
  return Object.keys(codigos).some(function (per) { var c = codigos[per]; return per !== "__cfg" && c && typeof c === "object" && String(c[k] || "").trim(); });
}
/* Una lista de propiedades o de trabajos sin su código. deja(x) → true si a esa fila sí le toca. */
function codSinCampo_(lista, deja) {
  if (!Array.isArray(lista)) return [];   // una celda que no se pudo leer no viaja en texto
  return lista.map(function (x) {
    if (!x || typeof x !== "object" || !String(x.codigoAcceso || "").trim() || (deja && deja(x))) return x;
    return Object.assign({}, x, { codigoAcceso: "", _sc: 1 });
  });
}
function codSinVersiones_(sv) {
  if (!sv || typeof sv !== "object" || Array.isArray(sv)) return {};
  var o = {};
  Object.keys(sv).forEach(function (f) {
    o[f] = Array.isArray(sv[f]) ? sv[f].map(function (v) { return v && Array.isArray(v.filas) ? Object.assign({}, v, { filas: codSinCampo_(v.filas) }) : v; }) : [];
  });
  return o;
}
/* Los códigos de los trabajos de una persona, de ayer en adelante: lo que la pantalla le muestra hoy, y nada más.
   Con ellos, codigoVigente da lo mismo que con todos (lo comprueba .github/codigos-permisos.js). */
function codSuyos_(r, fichas, hoy, lista) {
  var todos = r.codigos && typeof r.codigos === "object" ? r.codigos : {}, desde = SCHED.shift(hoy, -1), out = { __sin: 1 }, cfg = {}, props = {}, I = codIndice_(lista), notas;
  /* Suyo y en firme. Una fila que falle al revisarla sale sin código: nunca tumba la lectura. */
  var esMia = function (s) {
    try { var d = s && typeof s === "object" ? codFecha_(s.fecha) : ""; if (!d || d < desde || !codEsDe_(s, fichas)) return false; if (notas === undefined) notas = codNotasVer_(); return codEnFirme_(s, I, notas); } catch (e) { return false; }
  };
  (Array.isArray(r.schedules) ? r.schedules : []).forEach(function (s) {
    if (!esMia(s)) return;
    try {
      var k = normProp_(s.propiedad), f = codFecha_(s.fecha), suyas = {};
      [quincenaLlave_(f), SCHED.lunesDe(f)].forEach(function (per) {
        var c = todos[per]; if (per !== "__cfg" && c && typeof c === "object" && c[k] != null) suyas[per] = c[k];
      });
      Object.keys(suyas).forEach(function (per) { (out[per] = out[per] || {})[k] = suyas[per]; });
      if (todos.__cfg && todos.__cfg[k]) cfg[k] = todos.__cfg[k];
      props[k] = 1;
    } catch (e) {}
  });
  if (Object.keys(cfg).length) out.__cfg = cfg;
  /* El código viejo de la ficha solo vale si a esa propiedad nunca se le cargó uno: si ya tuvo, no viaja. */
  var vale = function (nombre) { try { var k = normProp_(nombre); return !!props[k] && !codYaTuvo_(todos, k); } catch (e) { return false; } };
  return {
    codigos: out,
    schedules: codSinCampo_(r.schedules, function (s) { return esMia(s) && vale(s.propiedad); }),
    props: codSinCampo_(r.props, function (x) { return vale(x.name); })
  };
}
/* La configuración que sale por internet, ya armada según el papel (lecturas.js), sin los códigos que no le tocan a quien lee. */
function codCfgPara_(r, p, ses, lista) {
  var q = codQuien_(p, ses, lista);
  try { codMedirLectura_(q, r, ses, lista); } catch (e) { console.warn("codMedirLectura_: " + e); }   // medir nunca rompe la lectura
  if (q.recibe === "todos" || !r || typeof r !== "object") return r;
  var o = Object.assign({}, r), suyos = null;
  if (q.recibe === "suyos") { try { suyos = codSuyos_(r, q.fichas, codHoy_(), lista); } catch (e) { console.warn("codSuyos_: " + e); } }   // si falla, sale sin códigos y la pantalla abre
  if (!suyos) suyos = { codigos: { __sin: 1 }, props: codSinCampo_(r.props), schedules: codSinCampo_(r.schedules) };
  o.codigos = suyos.codigos; if ("props" in r) o.props = suyos.props; if ("schedules" in r) o.schedules = suyos.schedules;
  if ("schedvers" in r) o.schedvers = codSinVersiones_(r.schedvers);
  return o;
}
/* Lo que la app carga después (getHeavy): las versiones de la programación llevan cada trabajo completo. */
function codHeavyPara_(r, p, ses) {
  if (!r || typeof r !== "object" || !("schedvers" in r) || codQuien_(p, ses, epiVendors_()).recibe === "todos") return r;
  return Object.assign({}, r, { schedvers: codSinVersiones_(r.schedvers) });
}

/* ═══ GUARDAR ═══ saveConfig que llega de internet pasa por aquí antes de tocar la hoja. */
function codAlGuardar_(p, ses) {
  var key = String(p.key); if (key !== "codigos" && key !== "props" && key !== "schedules") return p;
  var q = codQuien_(p, ses, epiVendors_());
  if (key === "codigos") {
    if (!q.cambia) throw new Error("Los códigos de acceso los cambia un administrador. No se guardó nada.");
    var v = p.value; if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { v = null; } }
    if (v && typeof v === "object" && "__sin" in v) throw new Error("Esta pantalla abrió sin los códigos. Recarga la página y vuelve a intentarlo. No se guardó nada.");
    return p;
  }
  var llega = epiArr_(p.value); if (!llega) throw new Error("Guardado bloqueado: «" + key + "» debe ser una lista. No se tocó la hoja.");
  /* Quien no los cambia conserva siempre el código guardado. Un administrador, solo en lo que su pantalla recibió sin código («_sc»). */
  var marcada = llega.some(function (x) { return x && x._sc; });
  if (key === "props") return q.cambia && !marcada ? p : Object.assign({}, p, { value: codProps_(llega, q.cambia) });
  if (!q.cambia) return Object.assign({}, p, { value: codRutaEquipo_(llega, q) });
  codAdminLimpia_(llega);   // a quien un administrador pone en un trabajo deja de estar anotado
  return marcada ? Object.assign({}, p, { value: codRutaAdmin_(llega) }) : p;
}
/* Las propiedades guardadas, por su número y por su nombre. Si la lista guardada no se puede leer, no se guarda encima (estricto). */
function codPropsVivas_(estricto) {
  var l = getConfig({ slim: true }).props, porId = Object.create(null), porNombre = Object.create(null);
  if (estricto && l != null && l !== "" && !Array.isArray(l)) throw new Error("La lista de propiedades guardada no se pudo leer. No se guardó nada: avísale al administrador principal.");
  l = Array.isArray(l) ? l : [];
  l.forEach(function (x, i) { if (!x || typeof x !== "object") return; if (x.id != null && !(String(x.id) in porId)) porId[String(x.id)] = i; var n = normProp_(x.name); if (!(n in porNombre)) porNombre[n] = i; });
  return { lista: l, cual: function (x) { var i = x.id != null && String(x.id) in porId ? porId[String(x.id)] : porNombre[normProp_(x.name)]; return i == null ? -1 : i; } };
}
function codProps_(llega, cambia) {
  var V = codPropsVivas_(true), de = function (i) { return i < 0 ? "" : String(V.lista[i].codigoAcceso || ""); };
  if (cambia) return llega.map(function (x) { if (!x || typeof x !== "object" || !x._sc) return x; var o = codCopia_(x); o.codigoAcceso = de(V.cual(x)); return o; });
  /* Quien no cambia códigos no agrega, no quita ni renombra propiedades: queda la lista guardada, con lo que cambió en cada una. */
  var pone = {}; llega.forEach(function (x) { if (!x || typeof x !== "object") return; var i = V.cual(x); if (i >= 0 && !(i in pone)) pone[i] = x; });
  return V.lista.map(function (v, i) {
    if (!v || typeof v !== "object" || !pone[i]) return v;
    var o = codCopia_(pone[i]); o.codigoAcceso = de(i);
    ["id", "name"].forEach(function (k) { if (k in v) o[k] = v[k]; else delete o[k]; });
    return o;
  });
}
/* Un administrador con una programación que su pantalla recibió sin códigos: en esas filas queda el código guardado. */
function codRutaAdmin_(llega) {
  var vivas = Object.create(null), V = codPropsVivas_();
  schedRead_().forEach(function (s) { var id = codFilaId_(s); if (!(id in vivas)) vivas[id] = s; });
  return llega.map(function (x) {
    if (!x || typeof x !== "object" || !x._sc) return x;
    var id = codFilaId_(x), o = codCopia_(x), i = V.cual({ name: x.propiedad });
    o.codigoAcceso = id in vivas ? String(vivas[id].codigoAcceso || "") : i < 0 ? "" : String(V.lista[i].codigoAcceso || "");
    return o;
  });
}
/* Un administrador (o el robot) guarda la programación: a quien él pone en un trabajo deja de estar anotado ahí, y lo que
   la nota recordaba de un trabajo al que él le cambia las personas ya no vale. Si no hay notas no hace nada. Nunca frena
   su guardado. El candado lo suelta codTrasGuardar_. */
function codAdminLimpia_(llega) {
  try {
    if (!codHayNotas_()) return;
    try { codCandado_(); } catch (e) { return; }
    var ayer = SCHED.shift(codHoy_(), -1), I = codIndice_(epiVendors_()), notas = codNotasTodas_(ayer), antes = codMapa_(schedRead_(), I, ayer), nuevo = codMapa_(llega, I, ayer);
    Object.keys(notas).forEach(function (d) {
      var dia = notas[d], cambio = false; if (dia.__todo) return;
      Object.keys(dia).forEach(function (j) {
        var e = dia[j], ahora = codDe_(nuevo, d, j), habia = codDe_(antes, d, j), puso = codSin_(ahora, habia);
        Object.keys(e.n).forEach(function (t) { if (puso.indexOf(t) >= 0 || habia.indexOf(t) < 0) { delete e.n[t]; cambio = true; } });
        if (puso.length || ahora.length !== habia.length) { if (Object.keys(e.o).length || e.h) cambio = true; e.o = {}; e.h = ""; }
        if (!Object.keys(e.n).length) { delete dia[j]; cambio = true; }
      });
      if (cambio) codNotaGuarda_(d, dia);
    });
  } catch (e) { console.warn("codAdminLimpia_: " + e); }
}
/* Quien no es administrador guarda la programación. En cada fila queda el código guardado. Un trabajo nuevo, o uno al
   que le cambia el día, la persona o la propiedad, tiene que llevar una fecha AAAA-MM-DD de verdad, no más de
   COD_AUTO_DIAS_ días adelante, y si le cambia la persona, quedar a nombre de alguien del equipo; si no, no se guarda
   nada. Con el candado puesto se anota, antes de escribir la hoja, a quién puso en cada trabajo; el candado lo suelta
   codTrasGuardar_, que después cuadra la nota con la hoja. */
function codRutaEquipo_(llega, q) {
  var I = codIndice_(epiVendors_()), V = codPropsVivas_(), hoy = codHoy_(), ayer = SCHED.shift(hoy, -1), tope = SCHED.shift(hoy, COD_AUTO_DIAS_), txt = function (x) { return x == null ? "" : String(x); };
  codCandado_();
  try {
    var guardadas = schedRead_(), vivas = Object.create(null);
    guardadas.forEach(function (s) { var id = codFilaId_(s); if (!(id in vivas)) vivas[id] = s; });
    var out = llega.map(function (x) {
      if (!x || typeof x !== "object") return x;
      var id = codFilaId_(x), v = id in vivas ? vivas[id] : null, o = codCopia_(x), i = V.cual({ name: x.propiedad });
      o.codigoAcceso = v ? String(v.codigoAcceso || "") : i < 0 ? "" : String(V.lista[i].codigoAcceso || "");   // un trabajo nuevo lleva el de su propiedad
      var mismaPersona = !!v && txt(o.vendorId) === txt(v.vendorId) && txt(o.vendorEmail) === txt(v.vendorEmail);
      if (mismaPersona && txt(o.fecha) === txt(v.fecha) && txt(o.propiedad) === txt(v.propiedad)) return o;
      var d = codFecha_(o.fecha);
      if (!d) throw new Error("Guardado bloqueado: un trabajo lleva una fecha que no es de la forma AAAA-MM-DD. No se guardó nada.");
      if (d < ayer) return o;   // de días pasados: ya no da códigos
      if (d > tope) throw new Error("Los cambios de ruta para más de " + COD_AUTO_DIAS_ + " días adelante los hace un administrador. No se guardó nada.");
      if (!mismaPersona) {
        var per = codPersona_(o);
        if ((per.id && !I.id[per.id]) || (per.em && !I.em[per.em])) throw new Error("Guardado bloqueado: un trabajo quedó a nombre de alguien que no está en el equipo. No se guardó nada.");
        o.vendorId = per.id; o.vendorEmail = per.em;
      }
      if (i >= 0) o.propiedad = String(V.lista[i].name);
      return o;
    });
    var antes = codMapa_(guardadas, I, ayer), nuevo = codMapa_(out, I, ayer), notas = codNotasTodas_(ayer), aut = codHuella_("a|" + (q.correo || "sin sesion")), toca = {}, dias = {}, sumo = {};
    /* Quien ya no está en la hoja, ni va a estar, sale de la nota antes de contar. */
    Object.keys(notas).forEach(function (d) {
      var dia = notas[d]; if (dia.__todo) return;
      Object.keys(dia).forEach(function (j) {
        var e = dia[j], habia = codDe_(antes, d, j), ahora = codDe_(nuevo, d, j);
        Object.keys(e.n).forEach(function (t) { if (habia.indexOf(t) < 0 && ahora.indexOf(t) < 0) { delete e.n[t]; dias[d] = 1; } });
        if (!Object.keys(e.n).length && !habia.length && !ahora.length) { delete dia[j]; dias[d] = 1; }
      });
    });
    var trabajos = {}; [antes, nuevo].forEach(function (m) { Object.keys(m).forEach(function (d) { Object.keys(m[d]).forEach(function (j) { trabajos[d + "|" + j] = [d, j]; }); }); });
    Object.keys(trabajos).forEach(function (k) {
      var d = trabajos[k][0], j = trabajos[k][1], ahora = codDe_(nuevo, d, j), habia = codDe_(antes, d, j), suma = codSin_(ahora, habia), quita = codSin_(habia, ahora);
      if (!suma.length && !quita.length) return;
      var dia = notas[d] = notas[d] || {}; if (dia.__todo) return;   // ese día ya no cuenta ninguna asignación
      var e = codTiene_(dia, j) ? dia[j] : null;
      if (e && e.h !== codHuella_(habia.join(","))) e.o = {};                                   // alguien más cambió ese trabajo: lo que se recordaba ya no vale
      if (e) suma = suma.filter(function (t) { return !codTiene_(e.o, t); });                   // vuelve quien estaba en firme: sigue en firme
      var firmes = quita.filter(function (t) { return !e || !codTiene_(e.n, t); });
      if (!e) { if (!suma.length) return; e = dia[j] = codEntrada_(); }
      suma.forEach(function (t) { if (!codTiene_(e.n, t)) { e.n[t] = aut; sumo[d] = 1; } });
      firmes.forEach(function (t) { if (!codTiene_(e.o, t)) { e.o[t] = aut; sumo[d] = 1; } });
      e.h = codHuella_(ahora.join(","));
      toca[k] = 1; dias[d] = 1;
    });
    /* Cada quien tiene su tope por día: el que lo pasa no guarda ese cambio, y los demás siguen guardando los suyos. */
    if (Object.keys(sumo).length) {
      var total = 0;
      Object.keys(notas).forEach(function (d) {
        var dia = notas[d], n = 0; if (dia.__todo) return;
        Object.keys(dia).forEach(function (j) { [dia[j].n, dia[j].o].forEach(function (m) { Object.keys(m).forEach(function (t) { if (m[t] === aut) n++; }); }); });
        total += n;
        if (sumo[d] && n > COD_AUTO_POR_PERSONA_) throw new Error("Ya hiciste muchos cambios de ruta para el " + d + " sin un administrador. Pídele a un administrador que haga este. No se guardó nada.");
      });
      if (total > COD_AUTO_TOTAL_) throw new Error("Ya hiciste muchos cambios de ruta sin un administrador. Pídele a un administrador que haga este. No se guardó nada.");
    }
    Object.keys(dias).forEach(function (d) { codNotaGuarda_(d, notas[d]); });
    COD_PASO_ = { antes: antes, I: I, ayer: ayer, aut: aut, toca: toca, dias: dias };
    return out;
  } catch (e) { codSuelta_(); throw e; }
}

/* ═══ «NECESITO UN CÓDIGO» ═══ */
function codPedidosLee_() { try { var l = JSON.parse(codProp_("EPI_COD_PEDIDOS") || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
/* Se guardan los de hoy: un pedido vale solo el día en que se hizo. Ninguno de hoy se bota para hacerle lugar a otro. */
function codPedidosGuarda_(l) {
  var hoy = codHoy_(); l = l.filter(function (x) { return x && x.fecha === hoy; });
  PropertiesService.getScriptProperties().setProperty("EPI_COD_PEDIDOS", JSON.stringify(l)); return l;
}
function codNombre_(v) { return String((v && (v.name || [v.primerNombre, v.primerApellido].filter(Boolean).join(" "))) || "Alguien del equipo").replace(/\s+/g, " ").trim().slice(0, 60); }
function codAdmins_(lista) { return lista.filter(function (v) { return v && v.isAdmin && v.active && v.email; }).map(function (v) { return v.email; }); }
/* Aviso por correo, el canal que Epi ya usa con los administradores. Si el correo falla, el código igual se entrega y queda anotado. */
function codAvisar_(a, asunto, texto) {
  try { if (a.length) notify({ to: a, subject: asunto, body: texto }); }
  catch (e) { try { bitLog_("error", "No salió el aviso de un pedido de código: " + e, "Sistema · códigos"); } catch (e2) {} }
}
/* Cuántos pedidos lleva esta persona en las últimas horas (la caché dura 6). Se cuenta con el candado puesto (codPedir_). */
function codCuenta_(ficha) {
  var c = CacheService.getScriptCache(), k = "codp_" + String(ficha).replace(/[^A-Za-z0-9_\-]/g, "_").slice(0, 80), n = Number(c.get(k) || 0) + 1;
  c.put(k, String(n), 21600); return n;
}
function codVence_(codigos, k, hoy) {
  return ((codigos || {}).__cfg || {})[k] && codigos.__cfg[k].mode === "permanent" ? "" : SCHED.shift(quincenaLlave_(hoy), 13);
}
/* El código de hoy de una propiedad, con la misma cuenta que la pantalla y el correo de la ruta. */
function codDeHoy_(cfg, nombre, hoy) {
  var k = normProp_(nombre), codigos = cfg.codigos && typeof cfg.codigos === "object" ? cfg.codigos : {};
  var fila = (Array.isArray(cfg.schedules) ? cfg.schedules : []).filter(function (s) { return s && String(s.fecha || "").slice(0, 10) === hoy && normProp_(s.propiedad) === k && s.codigoAcceso; })[0];
  var prop = (Array.isArray(cfg.props) ? cfg.props : []).filter(function (x) { return x && normProp_(x.name) === k; })[0] || {};
  return { noUsa: ((codigos.__cfg || {})[k] || {}).mode === "none", codigo: codigoVigente_(codigos, nombre, hoy, (fila && fila.codigoAcceso) || prop.codigoAcceso), vence: codVence_(codigos, k, hoy) };
}

function codPedir_(p, ses) {
  if (!ses) throw new Error("Entra con tu cuenta de Spacio AM para pedir un código.");
  var cfg = getConfig({ slim: true }), lista = epiListaDe_(cfg), q = codQuien_(p, ses, lista);
  if (q.recibe === "ninguno") throw new Error("Tu usuario no tiene una ficha activa en el equipo de Epi. Pídele a un administrador que la revise.");
  var motivo = String(p.motivo == null ? "" : p.motivo).replace(/\s+/g, " ").trim();
  if (motivo.replace(/[^A-Za-zÀ-ÿ0-9]/g, "").length < COD_MOTIVO_MIN_) throw new Error("Escribe el motivo: cuéntanos para qué necesitas el código.");
  motivo = motivo.slice(0, COD_MOTIVO_MAX_);
  var k = normProp_(p.propiedad), prop = (Array.isArray(cfg.props) ? cfg.props : []).filter(function (x) { return x && x.name && normProp_(x.name) === k; })[0];
  if (!k || !prop) throw new Error("Esa propiedad no está en la lista.");
  var hoy = codHoy_(), nombre = String(prop.name), ficha = q.fichas[0] || { id: "admin", name: q.correo }, quien = codNombre_(ficha), admins = codAdmins_(lista);
  /* «Suyo» es un trabajo de hoy que le asignó un administrador o el servidor. Si se lo puso sin un administrador, se dice así. */
  var I = codIndice_(lista), notas, suyo = false, sinAdmin = false;
  if (q.fichas.length) (Array.isArray(cfg.schedules) ? cfg.schedules : []).forEach(function (s) {
    try {
      if (!s || typeof s !== "object" || codFecha_(s.fecha) !== hoy || normProp_(s.propiedad) !== k || !codEsDe_(s, q.fichas)) return;
      if (notas === undefined) notas = codNotasVer_();
      if (codEnFirme_(s, I, notas)) suyo = true; else sinAdmin = true;
    } catch (e) {}
  });
  sinAdmin = sinAdmin && !suyo;
  var anota = function (como) {
    bitLog_("codigo", quien + " pidió el código de «" + nombre + "» (" + (suyo ? "es de sus trabajos de hoy" : sinAdmin ? "se lo asignó sin un administrador" : "no es de sus trabajos de hoy") + "). Motivo: " + motivo + ". " + como, q.correo || "app",
      { ficha: String(ficha.id), propiedad: nombre, fecha: hoy, motivo: motivo, deSusTrabajos: suyo, sinAdministrador: sinAdmin });
  };
  var texto = function (como) { return quien + " pidió el código de acceso de " + nombre + ".\n\nMotivo: " + motivo + "\n" + (suyo ? "Es uno de sus trabajos de hoy." : sinAdmin ? "Se lo asignó sin un administrador." : "No es uno de sus trabajos de hoy.") + "\n\n" + como; };
  /* Con el candado puesto: la cuenta del tope y la lista de pedidos, para que dos pedidos a la vez no se salten nada. */
  var caso = "", pedido = null, si = null, lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { throw new Error("Epi está ocupado en este momento. Vuelve a pedirlo en un minuto."); }
  try {
    var deHoy = codPedidosLee_().filter(function (x) { return x && x.fecha === hoy; }), mios = deHoy.filter(function (x) { return String(x.ficha) === String(ficha.id); }), deEsta = mios.filter(function (x) { return x.k === k; });
    si = deEsta.filter(function (x) { return x.estado === "si"; })[0] || null;
    pedido = deEsta.filter(function (x) { return x.estado === "espera"; })[0] || null;
    if (q.cambia || si) caso = "entrega";
    else if (pedido) caso = "ya_espera";
    else if (deEsta.some(function (x) { return x.estado === "no"; })) caso = "no";   // el no vale por hoy para esa propiedad
    else if (!q.externo && codCuenta_(ficha.id) <= COD_TOPE_) caso = "entrega";
    else if (mios.length >= COD_ESPERA_FICHA_) caso = "tope";
    else if (deHoy.length >= COD_PEDIDOS_MAX_) caso = "lleno";
    else {
      pedido = { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), ficha: String(ficha.id), correo: String(ficha.email || q.correo).slice(0, 120), nombre: quien, propiedad: nombre.slice(0, 80), k: k, fecha: hoy, motivo: motivo.slice(0, 140), estado: "espera", ts: Date.now(), externo: q.externo };
      if (codPesa_(JSON.stringify(deHoy.concat([pedido]))) > COD_PROP_MAX_) { pedido = null; caso = "lleno"; }
      else { codPedidosGuarda_(deHoy.concat([pedido])); caso = "espera"; }
    }
  } finally { lock.releaseLock(); }
  if (caso === "ya_espera") return { estado: "espera", id: pedido.id, propiedad: nombre };
  if (caso === "no") return { estado: "no", propiedad: nombre };
  if (caso === "tope") throw new Error("Hoy ya hiciste " + COD_ESPERA_FICHA_ + " pedidos que necesitan el sí de un administrador. Si es urgente, llámale.");
  if (caso === "lleno") {
    try { var cl = CacheService.getScriptCache(); if (!cl.get("cod_lleno")) { cl.put("cod_lleno", "1", 3600); bitLog_("error", "La lista de pedidos de código de hoy está llena: los nuevos no entran hasta mañana. Quien necesite un código tiene que llamar a un administrador.", "Sistema · códigos"); } } catch (e) {}
    throw new Error("Hoy ya hay muchos pedidos de código. Llama a un administrador.");
  }
  codContar_(suyo ? "botonDentro" : "botonFuera");
  if (caso === "espera") {
    anota(q.externo ? "Es un proveedor externo: espera el sí de un administrador." : "Pasó de " + COD_TOPE_ + " pedidos seguidos: espera el sí de un administrador.");
    codContar_("esperaAdmin");
    codAvisar_(admins, "Piden un código de acceso: " + nombre, texto("Espera tu sí o tu no. Entra a Epi, a Configuración › Códigos › Pedidos de código."));
    return { estado: "espera", id: pedido.id, propiedad: nombre };
  }
  var d = codDeHoy_(cfg, nombre, hoy);
  if (d.noUsa) { anota("Esa propiedad no usa código."); return { estado: "no_usa", propiedad: nombre }; }
  if (!d.codigo) {
    anota("No hay un código cargado para hoy.");
    codAvisar_(admins, "Falta cargar un código de acceso: " + nombre, texto("No hay un código cargado para hoy en esa propiedad. Cárgalo en Epi, en Configuración › Códigos, y avísale."));
    return { estado: "sin_codigo", propiedad: nombre };
  }
  anota(si ? "Lo recibió con el sí de " + (si.por || "un administrador") + "." : "Lo recibió al momento.");
  var c = CacheService.getScriptCache(), ya = "coda_" + String(ficha.id).replace(/[^A-Za-z0-9_\-]/g, "_").slice(0, 60) + "_" + Utilities.base64EncodeWebSafe(k).slice(0, 80);
  if (!q.cambia && !si && !c.get(ya)) { c.put(ya, "1", 21600); codAvisar_(admins, "Código de acceso pedido: " + nombre, texto("Lo recibió al momento. Quedó anotado en la Bitácora. Si no debía pedirlo, revísalo con esa persona.")); }
  return { estado: "entregado", codigo: d.codigo, propiedad: nombre, vence: d.vence };
}

/* Los pedidos de hoy. Un administrador ve todos, sin códigos, para decir sí o no. Cada persona ve los suyos; el que ya tiene el sí trae su código. */
function codPedidos_(p, ses) {
  var cfg = getConfig({ slim: true }), lista = epiListaDe_(cfg), q = codQuien_(p, ses, lista), hoy = codHoy_();
  var ve = function (x) { return { id: x.id, nombre: x.nombre, propiedad: x.propiedad, fecha: x.fecha, motivo: x.motivo, estado: x.estado, ts: x.ts, externo: !!x.externo, por: x.por || "" }; };
  var l = codPedidosLee_().filter(function (x) { return x && x.fecha === hoy; });
  if (q.cambia) return { admin: true, pedidos: l.map(ve) };
  var ids = {}; q.fichas.forEach(function (v) { ids[String(v.id)] = 1; });
  return { admin: false, pedidos: l.filter(function (x) { return ids[String(x.ficha)]; }).map(function (x) {
    var o = ve(x);
    if (x.estado === "si") { var d = codDeHoy_(cfg, x.propiedad, hoy); o.codigo = d.codigo; o.vence = d.vence; if (!d.codigo) o.estado = d.noUsa ? "no_usa" : "sin_codigo"; }
    return o;
  }) };
}
/* El sí o el no de un administrador a un pedido en espera. */
function codResponder_(p, ses) {
  var lista = epiVendors_(), q = codQuien_(p, ses, lista);
  if (!q.cambia) throw new Error("El sí a un pedido de código lo da un administrador.");
  var por = esRobot_(p) ? "el robot del Hub" : codNombre_(q.fichas[0] || { name: q.correo }), lock = LockService.getScriptLock(), x = null;
  lock.waitLock(20000);
  try {
    var l = codPedidosLee_(); x = l.filter(function (y) { return y && y.id === String(p.id) && y.fecha === codHoy_(); })[0];
    if (!x) throw new Error("Ese pedido ya no está: los pedidos valen solo el día en que se hacen.");
    if (x.estado !== "espera") return { ya: true, estado: x.estado };
    x.estado = truthy_(p.si) ? "si" : "no"; x.por = por; x.tsR = Date.now();
    codPedidosGuarda_(l);
  } finally { lock.releaseLock(); }
  bitLog_("codigo", por + " dijo que " + (x.estado === "si" ? "sí" : "no") + " al pedido de código de «" + x.propiedad + "» de " + x.nombre + ".", q.correo || "robot", { pedido: x.id, ficha: x.ficha, propiedad: x.propiedad });
  codAvisar_([x.correo].filter(Boolean), x.estado === "si" ? "Ya puedes ver el código que pediste" : "Tu pedido de código no fue aprobado",
    x.estado === "si" ? "Un administrador dijo que sí a tu pedido del código de " + x.propiedad + ".\n\nAbre Epi y entra a tu programación. Al final, en «Necesito un código», está tu pedido con el código. Vale solo por hoy."
      : "Un administrador dijo que no a tu pedido del código de " + x.propiedad + ".\n\nSi lo necesitas, llámale para contarle.");
  return { ya: false, estado: x.estado };
}

/* ═══ MEDICIÓN ═══ Solo números, en la Propiedad EPI_COD_MEDICION. Nunca rompe lo que mide. */
function codContar_(que, n) {
  try {
    var lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return;
    try {
      var pr = PropertiesService.getScriptProperties(), m = {}, hoy = codHoy_(), corte = SCHED.shift(hoy, -35);
      try { m = JSON.parse(pr.getProperty("EPI_COD_MEDICION") || "{}") || {}; } catch (e) { m = {}; }
      if (!m.desde) m.desde = hoy;
      m[que] = (Number(m[que]) || 0) + (n || 1);
      m.dias = m.dias || {}; m.dias[hoy] = m.dias[hoy] || {}; m.dias[hoy][que] = (Number(m.dias[hoy][que]) || 0) + (n || 1);
      Object.keys(m.dias).forEach(function (f) { if (f < corte) delete m.dias[f]; });
      pr.setProperty("EPI_COD_MEDICION", JSON.stringify(m));
    } finally { lock.releaseLock(); }
  } catch (e) { console.warn("codContar_: " + e); }
}
/* En cada lectura de alguien del equipo (una vez por persona cada 6 horas): con «cada quien sus códigos» encendido,
   ¿cuántos códigos de los trabajos que su pantalla le muestra hoy y mañana no le habrían llegado? */
function codMedirLectura_(q, r, ses, lista) {
  if (!ses || q.cambia) return;
  var c = CacheService.getScriptCache(), hoy = codHoy_(), k = "codm_" + String(ses.user_id || q.correo).replace(/[^A-Za-z0-9_\-@.]/g, "_").slice(0, 90) + "_" + hoy;
  if (c.get(k)) return;
  if (q.recibe === "ninguno") {
    if (!q.conPermiso) return;
    c.put(k, "1", 21600); codContar_("sinFicha");
    bitLog_("codigo", "Una cuenta con permiso de Epi no recibió códigos: no tiene una ficha activa en el equipo. Si es de alguien del equipo, revisa su correo en Configuración › Equipo.", q.correo || "app");
    return;
  }
  if (!codMide_() || (codPorTrabajo_() && !q.externo)) return;
  c.put(k, "1", 21600);
  var m = q.correo, manana = SCHED.shift(hoy, 1), todos = r.codigos && typeof r.codigos === "object" ? r.codigos : {};
  /* La ficha con la que la pantalla reconoce a esta persona: por su correo o por uno anterior. */
  var pantalla = lista.filter(function (v) { return v && (epiCorreo_(v.email) === m || (v.prevEmails || []).some(function (e) { return epiCorreo_(e) === m; })); }).slice(0, 1);
  var suyos = codSuyos_(r, q.fichas, hoy, lista), faltan = 0, filas = {};
  (suyos.schedules || []).forEach(function (s) { if (s) filas[String(s.id)] = s; });
  (Array.isArray(r.schedules) ? r.schedules : []).forEach(function (s) {
    var f = s && String(s.fecha || "").slice(0, 10); if (!s || (f !== hoy && f !== manana) || !codEsDe_(s, pantalla.length ? pantalla : q.fichas)) return;
    var ve = codigoVigente_(todos, s.propiedad, f, s.codigoAcceso);
    if (ve && codigoVigente_(suyos.codigos, s.propiedad, f, (filas[String(s.id)] || {}).codigoAcceso) !== ve) faltan++;
  });
  if (q.externo) {   // a un proveedor externo ya le llegan solo los de sus trabajos: esto no es «habría», es lo que pasó
    if (faltan) { codContar_("externoSin", faltan); bitLog_("codigo", "Un proveedor externo tiene " + faltan + (faltan === 1 ? " trabajo" : " trabajos") + " de hoy o mañana sin su código: no se lo asignó un administrador, o su correo no es el de su ficha. Puede pedirlo con «Necesito un código».", q.correo || "app"); }
    return;
  }
  codContar_("lecturas");
  if (faltan) { codContar_("sinCodigo", faltan); bitLog_("codigo", "Medición: con «cada quien sus códigos» encendido, una persona habría quedado hoy sin " + faltan + (faltan === 1 ? " código." : " códigos."), q.correo || "app"); }
}
/* La cuenta, para decidir si se enciende. La ven los administradores y el robot. */
function codMedicion_(p, ses) {
  if (!codQuien_(p, ses, epiVendors_()).cambia) throw new Error("La medición la ven los administradores.");
  var m = {}; try { m = JSON.parse(codProp_("EPI_COD_MEDICION") || "{}") || {}; } catch (e) { m = {}; }
  var n = function (k) { return Number(m[k]) || 0; };
  return { porTrabajo: codPorTrabajo_(), mide: codMide_(), desde: m.desde || "", lecturas: n("lecturas"), sinCodigo: n("sinCodigo"), sinFicha: n("sinFicha"),
    botonDentro: n("botonDentro"), botonFuera: n("botonFuera"), esperaAdmin: n("esperaAdmin"), externoSin: n("externoSin"), dias: m.dias || {} };
}
