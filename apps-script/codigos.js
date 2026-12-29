/* ═══ CÓDIGOS DE ACCESO: QUIÉN LOS RECIBE, QUIÉN LOS CAMBIA Y CÓMO SE PIDEN ═══════════════════
   El servidor decide quién recibe los códigos; la pantalla no es la defensa. Una sola función lo dice (codQuien_) y todo
   lo demás le pregunta a ella.
   · Los cambian (crear, cambiar, borrar): los administradores y el robot del Hub. Nadie más.
   · Los reciben: los administradores, el robot y quien tiene una ficha activa en el equipo de Epi. A los demás la
     respuesta les sale sin códigos: ni los de Configuración › Códigos, ni el de la propiedad, ni el de cada trabajo
     (tampoco en las versiones de la programación). Lo que salió sin código va marcado («__sin» en los códigos, «_sc» en
     una propiedad o un trabajo): si esa pantalla lo guarda de vuelta, el código guardado se conserva.
   · «Necesito un código» (pedirCodigo): para reemplazos y emergencias. Quien tiene ficha activa lo pide con un motivo y
     lo recibe al momento; queda en la Bitácora (quién, qué propiedad, motivo, hora) y sale aviso a los administradores
     por correo, como los demás avisos de Epi. El código nunca se escribe en la Bitácora ni en el correo. Un proveedor
     externo, y quien pasa del tope, espera el sí de un administrador (responderCodigo).
   · Cada quien, solo los códigos de sus trabajos: está escrito y APAGADO. Se enciende con la Propiedad del script
     EPI_CODIGOS_POR_TRABAJO = 1 y se apaga al instante borrándola. Mientras está apagado se mide (codigosMedicion)
     cuántas veces alguien habría quedado sin código; la medición se apaga con EPI_CODIGOS_MEDIR = 0.
   Los procesos del servidor (el correo de la ruta) leen con getConfig y codigosGuardados_: no pasan por aquí y siguen igual.
   Revisión: .github/codigos-permisos.js
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
var COD_MOTIVO_MIN_ = 8;      // letras del motivo: «para qué lo necesitas»
var COD_MOTIVO_MAX_ = 300;
var COD_TOPE_ = 6;            // pedidos por persona cada 6 horas; del séptimo en adelante espera el sí de un administrador
var COD_PEDIDOS_MAX_ = 20;    // pedidos en espera que se guardan (hoy y ayer)

function codProp_(k) { try { return String(PropertiesService.getScriptProperties().getProperty(k) || ""); } catch (e) { return ""; } }
function codPorTrabajo_() { return codProp_("EPI_CODIGOS_POR_TRABAJO") === "1"; }
function codMide_() { return codProp_("EPI_CODIGOS_MEDIR") !== "0"; }
function codHoy_() { return Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"); }

/* LA función: qué puede hacer con los códigos quien llama.
   cambia: crear, cambiar y borrar · recibe: "todos", "suyos" (los de sus trabajos) o "ninguno" · fichas: sus fichas activas. */
function codQuien_(p, ses, lista) {
  var L = epiLector_(p, ses, lista), fichas = L.propias.length ? L.propias : L.otras, admin = L.nivel >= 3;
  return {
    nivel: L.nivel, cambia: admin, fichas: fichas, correo: L.correo || "", conPermiso: !!(ses && epiRol_(ses)),
    recibe: admin ? "todos" : !fichas.length ? "ninguno" : codPorTrabajo_() ? "suyos" : "todos",
    externo: !admin && fichas.length > 0 && fichas.every(function (v) { return v.tipo === "externo"; })
  };
}
/* Para la pantalla: va junto a «yo», como «codigosYo». Solo dice qué puede; no lleva ningún código. */
function codYo_(p, ses, lista) {
  var q = codQuien_(p, ses, lista);
  return { recibe: q.recibe, cambia: q.cambia, pide: q.fichas.length > 0, externo: q.externo };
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
  var todos = r.codigos && typeof r.codigos === "object" ? r.codigos : {}, desde = SCHED.shift(hoy, -1), out = { __sin: 1 }, cfg = {}, mias = {}, props = {};
  var esMia = function (s) { return !!s && String(s.fecha || "").slice(0, 10) >= desde && codEsDe_(s, fichas); };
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
  var llega = epiArr_(p.value); if (!llega) return p;
  /* Quien no los cambia conserva siempre el código guardado. Un administrador, solo en lo que su pantalla recibió sin código («_sc»). */
  if (q.cambia && !llega.some(function (x) { return x && x._sc; })) return p;
  var vivo = key === "props" ? codVivoProps_() : codVivoRuta_();
  return Object.assign({}, p, { value: llega.map(function (x) {
    if (!x || typeof x !== "object" || (q.cambia && !x._sc)) return x;
    var c = vivo(x), o = Object.assign({}, x); delete o._sc;
    if (c || "codigoAcceso" in x) o.codigoAcceso = c;
    return o;
  }) });
}
/* El código guardado de cada propiedad y de cada trabajo, para ponerlo de vuelta. */
function codVivoProps_() {
  var porId = {}, porNombre = {}, l = getConfig({ slim: true }).props;
  (Array.isArray(l) ? l : []).forEach(function (x) { if (!x) return; var c = String(x.codigoAcceso || ""); if (x.id != null) porId[String(x.id)] = c; porNombre[normProp_(x.name)] = c; });
  return function (x) { return (x.id != null && String(x.id) in porId ? porId[String(x.id)] : porNombre[normProp_(x.name)]) || ""; };
}
function codVivoRuta_() {
  var porId = {}, deProp = codVivoProps_(), id = function (s) { return String(s.id || (String(s.fecha || "").slice(0, 10) + "|" + (s.propiedad || "") + "|" + (s.tipo || ""))); };
  schedRead_().forEach(function (s) { porId[id(s)] = String(s.codigoAcceso || ""); });
  return function (s) { return id(s) in porId ? porId[id(s)] : deProp({ name: s.propiedad }); };   // un trabajo nuevo lleva el de su propiedad
}

/* ═══ «NECESITO UN CÓDIGO» ═══ */
function codPedidosLee_() { try { var l = JSON.parse(codProp_("EPI_COD_PEDIDOS") || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function codPedidosGuarda_(l) {
  var ayer = SCHED.shift(codHoy_(), -1);
  l = l.filter(function (x) { return x && String(x.fecha) >= ayer; }).slice(-COD_PEDIDOS_MAX_);
  PropertiesService.getScriptProperties().setProperty("EPI_COD_PEDIDOS", JSON.stringify(l)); return l;
}
function codNombre_(v) { return String((v && (v.name || [v.primerNombre, v.primerApellido].filter(Boolean).join(" "))) || "Alguien del equipo").replace(/\s+/g, " ").trim().slice(0, 60); }
function codAdmins_(lista) { return lista.filter(function (v) { return v && v.isAdmin && v.active && v.email; }).map(function (v) { return v.email; }); }
/* Aviso por correo, el canal que Epi ya usa con los administradores. Si el correo falla, el código igual se entrega y queda anotado. */
function codAvisar_(a, asunto, texto) {
  try { if (a.length) notify({ to: a, subject: asunto, body: texto }); }
  catch (e) { try { bitLog_("error", "No salió el aviso de un pedido de código: " + e, "Sistema · códigos"); } catch (e2) {} }
}
/* Cuántos pedidos lleva esta persona en las últimas horas (la caché dura 6). */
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
  codContar_(suyo ? "botonDentro" : "botonFuera");

  /* Ya tiene el sí de un administrador para esta propiedad, hoy. */
  var pedidos = codPedidosLee_(), mio = function (x) { return x && String(x.ficha) === String(ficha.id) && x.k === k && x.fecha === hoy; };
  var si = pedidos.filter(function (x) { return mio(x) && x.estado === "si"; })[0], enEspera = pedidos.filter(function (x) { return mio(x) && x.estado === "espera"; })[0];
  if (enEspera) return { estado: "espera", id: enEspera.id, propiedad: nombre };
  var espera = !q.cambia && !si && (q.externo || codCuenta_(ficha.id) > COD_TOPE_);
  if (espera) {
    var nuevo = { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), ficha: String(ficha.id), correo: String(ficha.email || q.correo), nombre: quien, propiedad: nombre, k: k, fecha: hoy, motivo: motivo.slice(0, 140), estado: "espera", ts: Date.now(), externo: q.externo };
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { codPedidosGuarda_(codPedidosLee_().concat([nuevo])); } finally { lock.releaseLock(); }
    anota(q.externo ? "Es un proveedor externo: espera el sí de un administrador." : "Pasó de " + COD_TOPE_ + " pedidos seguidos: espera el sí de un administrador.");
    codContar_("esperaAdmin");
    codAvisar_(admins, "Piden un código de acceso: " + nombre, texto("Espera tu sí o tu no. Entra a Epi, a Configuración › Códigos › Pedidos de código."));
    return { estado: "espera", id: nuevo.id, propiedad: nombre };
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
    x.estado === "si" ? "Un administrador dijo que sí a tu pedido del código de " + x.propiedad + ".\n\nÁbrelo en Epi, en tu programación: el código aparece ahí. Vale solo por hoy."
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
  if (!codMide_() || codPorTrabajo_()) return;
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
  codContar_("lecturas");
  if (faltan) { codContar_("sinCodigo", faltan); bitLog_("codigo", "Medición: con «cada quien sus códigos» encendido, una persona habría quedado hoy sin " + faltan + (faltan === 1 ? " código." : " códigos."), q.correo || "app"); }
}
/* La cuenta, para decidir si se enciende. La ven los administradores y el robot. */
function codMedicion_(p, ses) {
  if (!codQuien_(p, ses, epiVendors_()).cambia) throw new Error("La medición la ven los administradores.");
  var m = {}; try { m = JSON.parse(codProp_("EPI_COD_MEDICION") || "{}") || {}; } catch (e) { m = {}; }
  var n = function (k) { return Number(m[k]) || 0; };
  return { porTrabajo: codPorTrabajo_(), mide: codMide_(), desde: m.desde || "", lecturas: n("lecturas"), sinCodigo: n("sinCodigo"), sinFicha: n("sinFicha"),
    botonDentro: n("botonDentro"), botonFuera: n("botonFuera"), esperaAdmin: n("esperaAdmin"), dias: m.dias || {} };
}
