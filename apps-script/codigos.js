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
     pantalla (un intercambio, una ausencia) queda anotado en EPI_COD_AUTOASIGNADAS y no da códigos por sí solo: ese se
     pide con el botón. La nota se hace después de guardar, con lo que quedó en la hoja (codTrasGuardar_). Deja de
     contar cuando un administrador o el servidor cambian a quién le toca, cuando el trabajo vuelve a quedar como
     estaba, o cuando pasa el día.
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
var COD_AUTO_MAX_ = 180;      // trabajos que asignó una pantalla que no es de administrador y siguen anotados
var COD_ANTES_ = null;        // en esta corrida: a quién le tocaba cada trabajo antes de que guardara esa pantalla
var COD_PROP_MAX_ = 8500;     // letras que caben en una Propiedad del script, con margen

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
function codHuella_(t) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8)).slice(0, 8); }
function codFilaId_(s) { return String(s.id || (String(s.fecha || "").slice(0, 10) + "|" + (s.propiedad || "") + "|" + (s.tipo || ""))); }
/* A quién le toca, qué propiedad y qué día: lo que decide qué código ve. */
function codAsig_(s) { return [String(s.vendorId == null ? "" : s.vendorId).trim(), String(s.vendorEmail == null ? "" : s.vendorEmail).replace(/\s+/g, "").toLowerCase(), String(s.fecha || "").slice(0, 10), normProp_(s.propiedad)].join("|"); }
/* { huella del trabajo: huella de su asignación }, de las filas como están en la hoja. */
function codAsigDe_(filas) { var m = Object.create(null); filas.forEach(function (s) { var h = codHuella_(codFilaId_(s)); if (!(h in m)) m[h] = codHuella_(codAsig_(s)); }); return m; }
/* Los trabajos a los que una pantalla que no es de administrador les cambió a quién le toca:
   { huella del trabajo: "fecha|asignaciones en firme|asignaciones sin firma" }. Con «__lleno» ninguna asignación cuenta (no cupo o no se pudo leer). */
function codAutoLee_() {
  var m; try { m = JSON.parse(codProp_("EPI_COD_AUTOASIGNADAS") || "{}"); } catch (e) { m = null; }
  return m && typeof m === "object" && !Array.isArray(m) ? m : { __lleno: "1" };
}
function codAutoVivas_(m) {
  var ayer = SCHED.shift(codHoy_(), -1), o = {};
  Object.keys(m).forEach(function (k) { if (k === "__lleno" || (typeof m[k] === "string" && m[k].slice(0, 10) >= ayer)) o[k] = m[k]; });
  return o;
}
function codAutoCabe_(o) { return Object.keys(o).length <= COD_AUTO_MAX_ && JSON.stringify(o).length <= COD_PROP_MAX_; }
/* ¿La asignación de este trabajo está en firme? No, si es una de las que anotó una pantalla que no es de administrador. */
function codEnFirme_(s, auto) {
  if (auto.__lleno) return false;
  var nota = auto[codHuella_(codFilaId_(s))]; if (typeof nota !== "string") return true;
  var no = nota.split("|")[2] || "";
  return no !== "*" && no.split(",").indexOf(codHuella_(codAsig_(s))) < 0;
}
/* Después de guardar la programación desde una pantalla que no es de administrador: se compara lo que quedó en la hoja
   con lo que había (COD_ANTES_) y se anota cada trabajo al que le cambió a quién le toca, qué propiedad o qué día.
   Se lee de la hoja, no de lo que mandó la pantalla: así la nota y la lectura cuentan lo mismo. Nunca rompe el guardado. */
function codTrasGuardar_() {
  var antes = COD_ANTES_; COD_ANTES_ = null; if (!antes) return;
  try {
    var auto = codAutoVivas_(codAutoLee_()), ayer = SCHED.shift(codHoy_(), -1), toca = false;
    schedRead_().forEach(function (s) {
      var f = String(s.fecha || "").slice(0, 10), h = codHuella_(codFilaId_(s)), a = codHuella_(codAsig_(s)), viva = h in antes ? antes[h] : "";
      if (f < ayer || viva === a) return;
      var t = typeof auto[h] === "string" ? auto[h].split("|") : null, ok = t && t[1] ? t[1].split(",") : [], no = t && t[2] ? t[2].split(",") : [];
      /* Lo que había antes y no estaba anotado lo puso un administrador o el servidor: eso sí está en firme. */
      if (viva && no.indexOf(viva) < 0 && ok.indexOf(viva) < 0) ok.push(viva);
      toca = true;
      if (ok.indexOf(a) >= 0 && no[0] !== "*") { delete auto[h]; return; }   // volvió a quedar como estaba en firme
      if (no[0] !== "*" && no.indexOf(a) < 0) no.push(a);
      auto[h] = f + "|" + ok.slice(-4).join(",") + "|" + (no.length > 6 || no[0] === "*" ? "*" : no.join(","));
    });
    if (!toca) return;
    if (!codAutoCabe_(auto)) {   // no debería pasar (codRuta_ lo frena antes): si pasa, ninguna asignación cuenta hasta que un administrador lo revise
      auto = codAutoVivas_(codAutoLee_()); auto.__lleno = "1";
      bitLog_("error", "Hay demasiados cambios de ruta hechos sin un administrador y ya no caben en la nota. Hasta que se revise, los códigos de los proveedores externos se piden con «Necesito un código». Después de revisar la programación, borra la Propiedad EPI_COD_AUTOASIGNADAS.", "Sistema · códigos");
    }
    PropertiesService.getScriptProperties().setProperty("EPI_COD_AUTOASIGNADAS", JSON.stringify(auto));
  } catch (e) {
    try { PropertiesService.getScriptProperties().setProperty("EPI_COD_AUTOASIGNADAS", JSON.stringify({ __lleno: "1" })); } catch (e2) {}
    try { bitLog_("error", "No se pudo anotar un cambio de ruta hecho sin un administrador: " + e + ". Hasta que se revise, los códigos de los proveedores externos se piden con «Necesito un código». Después de revisar la programación, borra la Propiedad EPI_COD_AUTOASIGNADAS.", "Sistema · códigos"); } catch (e3) {}
  }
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
function codSuyos_(r, fichas, hoy) {
  var todos = r.codigos && typeof r.codigos === "object" ? r.codigos : {}, desde = SCHED.shift(hoy, -1), out = { __sin: 1 }, cfg = {}, mias = {}, props = {}, auto = codAutoLee_();
  var esMia = function (s) { return !!s && String(s.fecha || "").slice(0, 10) >= desde && codEsDe_(s, fichas) && codEnFirme_(s, auto); };
  (Array.isArray(r.schedules) ? r.schedules : []).forEach(function (s) {
    if (!esMia(s)) return;
    var k = normProp_(s.propiedad), f = String(s.fecha).slice(0, 10); props[k] = 1; mias[String(s.id)] = 1;
    [quincenaLlave_(f), SCHED.lunesDe(f)].forEach(function (per) {
      var c = todos[per]; if (per !== "__cfg" && c && typeof c === "object" && c[k] != null) (out[per] = out[per] || {})[k] = c[k];
    });
    if (todos.__cfg && todos.__cfg[k]) cfg[k] = todos.__cfg[k];
  });
  if (Object.keys(cfg).length) out.__cfg = cfg;
  /* El código viejo de la ficha solo vale si a esa propiedad nunca se le cargó uno: si ya tuvo, no viaja. */
  var vale = function (nombre) { var k = normProp_(nombre); return !!props[k] && !codYaTuvo_(todos, k); };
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
  var o = Object.assign({}, r);
  var suyos = q.recibe === "suyos" ? codSuyos_(r, q.fichas, codHoy_()) : { codigos: { __sin: 1 }, props: codSinCampo_(r.props), schedules: codSinCampo_(r.schedules) };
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
  if (q.cambia && !llega.some(function (x) { return x && x._sc; })) return p;
  return Object.assign({}, p, { value: key === "props" ? codProps_(llega, q.cambia) : codRuta_(llega, q.cambia) });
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
function codRuta_(llega, cambia) {
  var vivas = Object.create(null), V = codPropsVivas_(), guardadas = schedRead_();
  guardadas.forEach(function (s) { var id = codFilaId_(s); if (!(id in vivas)) vivas[id] = s; });
  var out = llega.map(function (x) {
    if (!x || typeof x !== "object" || (cambia && !x._sc)) return x;
    var id = codFilaId_(x), o = codCopia_(x), i = V.cual({ name: x.propiedad });
    o.codigoAcceso = id in vivas ? String(vivas[id].codigoAcceso || "") : i < 0 ? "" : String(V.lista[i].codigoAcceso || "");   // un trabajo nuevo lleva el de su propiedad
    return o;
  });
  if (cambia) return out;
  /* Quien no es administrador: lo que cambie de a quién le toca se anota después de guardar (codTrasGuardar_). Si la nota
     ya está llena, no se guarda: así nunca queda un cambio sin anotar. */
  var antes = codAsigDe_(guardadas), auto = codAutoVivas_(codAutoLee_()), ayer = SCHED.shift(codHoy_(), -1), cambian = 0, nuevas = 0;
  out.forEach(function (o) {
    if (!o || typeof o !== "object" || String(o.fecha || "").slice(0, 10) < ayer) return;
    var h = codHuella_(codFilaId_(o)); if (antes[h] === codHuella_(codAsig_(o))) return;
    cambian++; if (!(h in auto)) nuevas++;
  });
  if (cambian && (Object.keys(auto).length + nuevas > COD_AUTO_MAX_ || JSON.stringify(auto).length + cambian * 60 > COD_PROP_MAX_)) {
    try { var c = CacheService.getScriptCache(); if (!c.get("cod_auto_lleno")) { c.put("cod_auto_lleno", "1", 3600); bitLog_("error", "Hay demasiados cambios de ruta hechos sin un administrador: los nuevos no se guardan. Revisa la programación; la nota está en la Propiedad EPI_COD_AUTOASIGNADAS.", "Sistema · códigos"); } } catch (e) {}
    throw new Error("Hay demasiados cambios de ruta sin revisar. Pídele a un administrador que revise la programación. No se guardó nada.");
  }
  COD_ANTES_ = antes;
  return out;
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
  var suyo = !!q.fichas.length && (Array.isArray(cfg.schedules) ? cfg.schedules : []).some(function (s) { return s && String(s.fecha || "").slice(0, 10) === hoy && normProp_(s.propiedad) === k && codEsDe_(s, q.fichas); });
  var anota = function (como) {
    bitLog_("codigo", quien + " pidió el código de «" + nombre + "» (" + (suyo ? "es" : "no es") + " de sus trabajos de hoy). Motivo: " + motivo + ". " + como, q.correo || "app",
      { ficha: String(ficha.id), propiedad: nombre, fecha: hoy, motivo: motivo, deSusTrabajos: suyo });
  };
  var texto = function (como) { return quien + " pidió el código de acceso de " + nombre + ".\n\nMotivo: " + motivo + "\n" + (suyo ? "Es uno de sus trabajos de hoy." : "No es uno de sus trabajos de hoy.") + "\n\n" + como; };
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
      if (JSON.stringify(deHoy.concat([pedido])).length > COD_PROP_MAX_) { pedido = null; caso = "lleno"; }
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
  var suyos = codSuyos_(r, q.fichas, hoy), faltan = 0, filas = {};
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
