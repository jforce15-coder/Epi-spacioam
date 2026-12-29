/* ═══ QUÉ RECIBE CADA QUIEN AL LEER ═══════════════════════════════════════════════════════════
   getConfig entrega la configuración según el papel de la sesión. Es una lista de lo que SÍ va (campos de la ficha y
   claves de Config): un campo o una clave nueva no llega a nadie más hasta agregarlo aquí.
   · Administrador principal y robot del Hub: todo, igual que siempre.
   · Cada persona: su propia ficha completa, sus adelantos y sus comprobantes de pago.
   · Administrador secundario: de los demás, además, teléfono, correos de avisos y tarifa (Programa y pagos), los
     comprobantes de trabajos y los montos de los adelantos (el descuento al pagar).
   · Sin sesión: nada (epiPideSesion_ responde antes, permisos.js).
   Una ficha recortada lleva «_r». Si vuelve en una lista que sí se puede guardar, se completa con la ficha viva
   (epiCompletar_): lo que una pantalla no recibió, no lo borra. Lo mismo con adelantos, pagos y solicitudes.
   El recorte va después de la caché: la copia guardada es la completa y nunca sale sin pasar por aquí.
   Revisión: .github/lecturas-equipo.js
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_FICHA_TODOS_ = ["id", "name", "primerNombre", "segundoNombre", "primerApellido", "segundoApellido", "empresa", "tipo", "categoria", "email", "foto", "active",
  "isAdmin", "adminPrincipal", "isSupervisor", "puedeVisitas", "puedeProfunda", "galeriaFotos", "zonas", "zonasPref", "zonasTop", "maxDia", "descansos", "avisoDias", "notifSetupDone"];
var EPI_FICHA_VE_ = {
  1: EPI_FICHA_TODOS_,
  2: EPI_FICHA_TODOS_.concat(["prevEmails"]),                                               // supervisión: reconoce reportes con un correo anterior
  3: EPI_FICHA_TODOS_.concat(["prevEmails", "phone", "telefono", "notifEmail", "tarifaLimpieza"])   // administrador secundario
};
var EPI_CFG_TODOS_ = ["props", "company", "extcats", "schedules", "schedvers", "schedRatings", "codigos", "feedback", "hospurlday", "hospurlweek", "notifprefs", "reviews", "reviews_sync",
  "rvCasos", "rvIA", "reservas", "reservasSync", "ausencias", "swaps", "formcfg", "hubTareas", "adelantosExiste"];
var EPI_ADV_VE_ = ["id", "vendorEmail", "vendorName", "monto", "cuotas", "modo", "cobroSemanal", "cobroQuincenal", "fechaInicio", "fechaDeposito", "status", "pausas", "ajustes",
  "frozenDebited", "frozenWeeks", "createdAt", "unified", "legacy", "origen", "fechaLiquidacion"];

/* Quién lee: { nivel, propias, otras }. nivel: 4 principal o robot · 3 secundario · 2 supervisión · 1 equipo · 0 sin sesión, fuera de Epi o con todas
   sus fichas de baja (epiDeBaja_), diga lo que diga su papel. */
function epiLector_(p, ses, lista) {
  if (esRobot_(p)) return { nivel: 4, propias: [], otras: [] };
  if (!ses) return { nivel: 0, propias: [], otras: [] };
  if (epiDeBaja_(ses, lista)) return { nivel: 0, propias: [], otras: [], baja: true, correo: epiCorreo_(ses.email) };
  var propias = epiMisFichas_(ses, lista), otras = propias.length ? [] : epiFichasPorOtroCorreo_(ses, lista), rol = epiRol_(ses);
  var nivel = epiEsPrincipal_(ses, lista) ? 4 : rol === "admin_secundario" || propias.some(function (v) { return v.isAdmin === true; }) ? 3
    : rol === "supervisor" || propias.some(function (v) { return v.isSupervisor === true; }) ? 2 : rol || propias.length ? 1 : 0;
  return { nivel: nivel, propias: propias, otras: otras, correo: epiCorreo_(ses.email) };
}
function epiSolo_(o, campos) {
  var r = {}; campos.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return r;
}
/* Una ficha para quien no la puede ver completa. planilla y salarioBase van en falso y en cero: la página anterior rellena lo que falta. */
function epiFichaCorta_(v, nivel) {
  var n = nivel === 3 || nivel === 2 ? nivel : 1;
  return Object.assign(epiSolo_(v, EPI_FICHA_VE_[n]), { planilla: false, salarioBase: 0, _r: n });
}
function epiFichaPara_(v, L) {
  if (!v || typeof v !== "object") return v;
  if (L.nivel === 4 || L.propias.some(function (x) { return x.id === v.id; })) return v;
  var c = epiFichaCorta_(v, L.nivel);
  if (L.otras.some(function (x) { return x.id === v.id; })) { ["phone", "tarifaLimpieza"].forEach(function (k) { if (v[k] !== undefined) c[k] = v[k]; }); if (!c.prevEmails) c.prevEmails = [L.correo]; }   // es suya por un correo anterior: que la pantalla la encuentre
  return c;
}
/* Los correos y nombres con los que se reconoce lo propio en adelantos y pagos. */
function epiMio_(L) {
  var c = {}, n = {}, nom = function (s) { return normName_(s).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
  L.propias.forEach(function (v) {
    [v.email, v.notifEmail].concat(v.prevEmails || []).forEach(function (e) { e = epiCorreo_(e); if (e) c[e] = 1; });
    [v.name, [v.primerNombre, v.primerApellido].filter(Boolean).join(" ")].forEach(function (s) { s = nom(s); if (s.indexOf(" ") > 0) n[s] = 1; });
  });
  return function (correo, nombre) { var e = epiCorreo_(correo); return e ? !!c[e] || (!!L.propias.length && !L.equipo[e] && !!n[nom(nombre)]) : !!n[nom(nombre)]; };
}
/* Un nombre solo identifica lo propio si el correo escrito ya no es de nadie del equipo. */
function epiConEquipo_(L, lista) {
  L.equipo = {}; lista.forEach(function (v) { [v.email, v.notifEmail].concat(v.prevEmails || []).forEach(function (e) { e = epiCorreo_(e); if (e) L.equipo[e] = 1; }); });
  L.mio = epiMio_(L); return L;
}
function epiPagoPara_(p, L) {
  if (!p || typeof p !== "object") return null;
  if (L.nivel === 4) return p;
  if (p.revisar) { p = Object.assign({}, p); delete p.revisar; }   // la marca es para el administrador principal
  if (L.nivel === 3 && !p.nomina && !p.nomKey && /^(lote|individual)$/.test(String(p.tipo || "lote"))) return p;
  var t = (p.tecnicos || []).filter(function (x) { return x && L.mio(x.vendorEmail, x.vendorName); }); if (!t.length) return null;
  if (t.length === (p.tecnicos || []).length) return p;
  var s = function (k) { return Math.round(t.reduce(function (a, x) { return a + (Number(x[k]) || 0); }, 0) * 100) / 100; };
  var r = Object.assign({}, p, { tecnicos: t, totalBruto: s("subtotal"), totalDescuento: s("adelanto"), totalNeto: s("neto"), _r: 1 }); delete r.nomina; return r;
}
function epiAdelantoPara_(a, L) {
  if (!a || typeof a !== "object") return null;
  if (L.nivel === 4 || L.mio(a.vendorEmail, a.vendorName)) return a;
  return L.nivel === 3 ? Object.assign(epiSolo_(a, EPI_ADV_VE_), { _r: 1 }) : null;
}
/* Lo que usa la pantalla Hoy del Hub, para quien administra otra app y no tiene papel en Epi: el programa de hoy en adelante,
   quién va, las entradas y salidas del día, las tareas del Hub y los códigos de las propiedades con trabajo hoy. */
var EPI_HOY_ = {
  schedules: ["id", "fecha", "hora", "horaFin", "propiedad", "vendorId", "vendorEmail", "vendorRaw", "tipo", "estado", "status", "entradaHoy", "origen"],
  vendors: ["id", "name", "primerNombre", "primerApellido", "email", "categoria", "active"],
  props: ["id", "name", "pausa", "sinProfundas", "altaEn"], reservas: ["propiedad", "checkIn", "checkOut", "status", "estado"]
};
function epiCfgHoy_(cfg) {
  var hoy = Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"), dia = function (x) { return String(x || "").slice(0, 10); }, casas = {}, r = { schedules: [], reservas: [], props: [] };
  var solo = function (l, k) { return (epiArr_(l) || []).filter(function (x) { return x && typeof x === "object"; }).map(function (x) { return epiSolo_(x, EPI_HOY_[k]); }); };
  (epiArr_(cfg.schedules) || []).forEach(function (s) {
    if (!s || dia(s.fecha) < hoy) return;
    var o = epiSolo_(s, EPI_HOY_.schedules); if (dia(s.fecha) === hoy) { casas[normProp_(s.propiedad)] = 1; if (s.codigoAcceso) o.codigoAcceso = s.codigoAcceso; } r.schedules.push(o);
  });
  Object.keys(cfg).forEach(function (k) { if (EPI_RX_VENDORS_.test(k)) r[k] = solo(cfg[k], "vendors"); else if (k === "vendors_n") r[k] = cfg[k]; });
  r.props = solo(cfg.props, "props"); r.reservas = solo(cfg.reservas, "reservas").filter(function (x) { return dia(x.checkIn) === hoy || dia(x.checkOut) === hoy; });
  if (cfg.hubTareas !== undefined) r.hubTareas = cfg.hubTareas;
  var c = cfg.codigos && typeof cfg.codigos === "object" ? cfg.codigos : {}, ult = Object.keys(c).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= hoy; }).sort().pop();
  var suyos = function (m) { var o = {}; Object.keys(m && typeof m === "object" ? m : {}).forEach(function (k) { if (casas[normProp_(k)]) o[k] = m[k]; }); return o; };
  r.codigos = { __cfg: suyos(c.__cfg) }; if (ult) r.codigos[ult] = suyos(c[ult]);
  return r;
}
/* Del historial de reportes, Hoy solo usa cuándo fue la última limpieza profunda. */
function epiProfundas_(r) {
  return Object.assign({}, r, { reports: (r.reports || []).filter(function (x) { return /profunda/i.test(String(x.categoria || "")); }).map(function (x) { return epiSolo_(x, ["id", "propiedad", "fecha", "categoria"]); }) });
}
function epiArr_(x) { if (typeof x === "string") { try { x = JSON.parse(x); } catch (e) { x = null; } } return Array.isArray(x) ? x : null; }

/* getConfig que pide internet. cfg = la configuración completa (sin contraseñas ni PIN). */
function epiCfgPara_(cfg, p, ses) {
  var lista = epiListaDe_(cfg), L = epiConEquipo_(epiLector_(p, ses, lista), lista);
  if (L.nivel === 4) return cfg;
  if (!L.nivel && !L.otras.length) return L.correo && !L.baja ? epiCfgHoy_(cfg) : {};   // la administración de otra app (epiSinPermiso_)
  var r = epiSolo_(cfg, EPI_CFG_TODOS_), hay = function (x) { return x; };
  Object.keys(cfg).forEach(function (k) {
    if (k === "vendors_n" || (L.nivel > 0 && k === "pagos_n")) r[k] = cfg[k];
    else if (EPI_RX_VENDORS_.test(k)) r[k] = Array.isArray(cfg[k]) ? cfg[k].map(function (v) { return epiFichaPara_(v, L); }) : "";   // una celda que no se pudo leer no viaja en texto
    else if (L.nivel > 0 && PGG_RX_.test(k)) r[k] = (epiArr_(cfg[k]) || []).map(function (x) { return epiPagoPara_(x, L); }).filter(hay);
  });
  if (!L.nivel) return r;
  if (Array.isArray(cfg.adelantos)) r.adelantos = cfg.adelantos.map(function (a) { return epiAdelantoPara_(a, L); }).filter(hay);
  if (Array.isArray(cfg.pagos_anulados)) r.pagos_anulados = cfg.pagos_anulados.map(function (x) { return epiSolo_(x || {}, ["id", "folio"]); });
  if (L.nivel === 3 && Array.isArray(cfg.regSol)) r.regSol = cfg.regSol.map(function (x) { return epiSolo_(x || {}, ["id", "estado", "perfil", "createdAt"]); });   // solo cuenta cuántas esperan
  return r;
}

/* Una lista que se puede guardar pero trae fichas (o adelantos) recortados: lo que esa pantalla no recibió sale de lo guardado.
   campos: los que sí recibió; con ellos, uno recortado que ya no está guardado no vuelve. */
function epiCompletar_(valor, lista, campos) {
  var l = epiArr_(valor); if (!l || !l.some(function (v) { return v && v._r; })) return valor;
  var viva = {}; lista.forEach(function (v) { viva[String(v.id)] = v; });
  return l.map(function (v) {
    if (!v || !v._r) return v;
    if (campos && !viva[String(v.id)]) return null;
    var ve = campos || EPI_FICHA_VE_[v._r] || EPI_FICHA_TODOS_, o = epiSolo_(v, ve.concat(["password"])), a = viva[String(v.id)];
    if (a) Object.keys(a).forEach(function (k) { if (ve.indexOf(k) < 0) o[k] = a[k]; });
    return o;
  }).filter(function (v) { return v !== null || !campos; });
}

/* ¿Es lo mismo? Un campo vacío y uno que falta cuentan igual, y el orden de los campos no importa. */
function epiOrden_(x) {
  if (Array.isArray(x)) return x.map(epiOrden_);
  if (!x || typeof x !== "object") return x;
  var o = {}; Object.keys(x).sort().forEach(function (k) { o[k] = epiOrden_(x[k]); }); return o;
}
function epiIgual_(a, b) { var t = function (x) { return x == null || x === "" || (Array.isArray(x) && !x.length) ? "" : JSON.stringify(epiOrden_(x)); }; return t(a) === t(b); }
function epiCambia_(pide, queda) { return Object.keys(pide).some(function (k) { return k !== "_r" && !epiIgual_(pide[k], queda[k]); }); }

/* Ajustes de planilla y solicitudes, guardados por el administrador principal. La pantalla dice qué ids había recibido
   («vio»): lo guardado que no esté ahí se conserva, porque esa pantalla no lo conocía. Sin «vio» no se quita nada.
   Un ajuste ya aplicado y una solicitud ya resuelta no vuelven atrás con una lista anterior. */
function epiUnirParte_(p) {
  var llega = epiArr_(p.value), vio = {}, lock = LockService.getScriptLock(); if (!llega) throw new Error("Guardado bloqueado: «" + p.key + "» debe ser una lista. No se tocó la hoja.");
  (Array.isArray(p.vio) ? p.vio : []).forEach(function (id) { vio[String(id)] = 1; });
  lock.waitLock(20000);
  try {
    var viva = epiListaViva_(p.key), esta = {}, van = {}, sueltos = {};
    viva.forEach(function (x) { if (x && x.id != null) esta[String(x.id)] = x; });
    var fin = llega.filter(function (x) { return x && typeof x === "object"; }).map(function (x) {
      if (x.id == null) { sueltos[JSON.stringify(x)] = 1; return x; }
      var a = esta[String(x.id)]; van[String(x.id)] = 1; if (!a) return x;
      if (p.key === "nomAjustes" && a.aplicado && !x.aplicado) return Object.assign({}, x, { aplicado: true, aplicadoEn: a.aplicadoEn });
      return p.key === "regSol" && a.estado && a.estado !== "nueva" && (x.estado || "nueva") === "nueva" ? a : x;
    });
    var quedan = viva.filter(function (x) { return x && (x.id == null ? !sueltos[JSON.stringify(x)] : !van[String(x.id)] && !vio[String(x.id)]); });
    fin = fin.concat(quedan);
    if (JSON.stringify(fin) !== JSON.stringify(viva)) { if (viva.length) cfgHistGuardar_(p.key, JSON.stringify(viva)); saveConfigPlano_(p.key, fin, {}); }
    return { saved: true, conservados: quedan };
  } finally { lock.releaseLock(); }
}
/* La lista guardada en Config, con el candado puesto. Si no se puede leer, no se guarda encima. */
function epiListaViva_(key) {
  var fila = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Config").getDataRange().getValues().filter(function (f) { return f[0] === key; })[0];
  var viva = fila && fila[1] !== "" ? epiArr_(fila[1]) : [];
  if (!viva) throw new Error("La lista guardada no se pudo leer. No se guardó nada: avísale al administrador principal.");
  return viva;
}

/* Lo que cada persona pone en su propio adelanto: lo pide, completa sus datos y lo firma. Aprobar, depositar, los montos y
   cerrar son del administrador principal, y lo guardado manda. */
var EPI_ADV_PIDE_ = ["id", "vendorEmail", "vendorName", "dpiNumber", "dpiPhoto", "monto", "cuotas", "cobroSemanal", "fechaDeposito", "fechaInicio", "firma", "contractText", "docs", "createdAt"];
function epiAdelantoNuevo_(n) {
  var o = epiSolo_(n, EPI_ADV_PIDE_), m = Number(o.monto), c = Number(o.cuotas);
  if (!(m > 0) || !(c >= 1) || !isFinite(m) || !isFinite(c)) return null;
  o.monto = m; o.cuotas = Math.round(c); o.cobroSemanal = Math.ceil(m / o.cuotas); o.pausas = [];
  o.status = o.docs && o.docs.id ? "por_firmar" : "pendiente"; if (o.docs && o.docs.estado === "firmado") o.docs = Object.assign({}, o.docs, { estado: "enviado" });
  return o;
}
/* doc: el contrato como está en Docs, si el servidor lo pudo leer (epiContratos_, docsfirma.js). Solo eso dice que está firmado. */
function epiAdelantoMio_(a, n, doc) {
  var docs = n.docs && typeof n.docs === "object" ? n.docs : null;
  if (a.status === "pendiente_tecnico" && n.status === "por_firmar" && docs && docs.id)
    return Object.assign({}, a, epiSolo_(n, ["dpiPhoto", "dpiNumber", "vendorName", "contractText", "firma"]), { status: "por_firmar", docs: docs.estado === "firmado" ? Object.assign({}, docs, { estado: "enviado" }) : docs });
  if (a.status !== "por_firmar" || !docs || !a.docs || String(docs.id) !== String(a.docs.id)) return a;
  var firma = epiFirmaVale_(doc, a), pide = n.status === "por_depositar" || docs.estado === "firmado";
  if (firma && pide) return Object.assign({}, a, { status: "por_depositar", firmadoEn: firma.en, docs: Object.assign({}, a.docs, { estado: "firmado", faltaFirma: false, certificado: firma.certificado, revisadoEn: docs.revisadoEn || Date.now() }) });
  if (n.status === "por_depositar") return a;   // sin comprobarlo en Docs, sigue por firmar
  var o = Object.assign({}, a, { docs: Object.assign({}, a.docs, epiSolo_(docs, ["estado", "certificado", "revisadoEn", "correo", "correoError", "faltaFirma"])) });
  if (o.docs.estado === "firmado") o.docs.estado = a.docs.estado;
  return o;
}

/* Adelantos, ajustes de planilla y solicitudes que guarda alguien que no recibió la lista completa: lo suyo se pone sobre la
   lista viva y lo demás queda como está. Si algo de lo que mandó no quedó, la respuesta no dice «guardado»: dice qué
   (descartados) y cómo está de verdad (vivos). */
var EPI_RX_PARTE_ = /^(adelantos|nomAjustes|regSol)$/;
function epiGuardarParte_(p, ses) {
  var llega = epiArr_(p.value); if (!llega) throw new Error("Guardado bloqueado: «" + p.key + "» debe ser una lista. No se tocó la hoja.");
  var equipo = epiVendors_(), L = epiConEquipo_(epiLector_(p, ses, equipo), equipo), lock = LockService.getScriptLock();
  var enDocs = p.key === "adelantos" ? epiContratos_(llega, L, p.session) : {};   // antes del candado: Docs puede tardar
  lock.waitLock(20000);
  try {
    var viva = epiListaViva_(p.key), opts = {}, no = [];
    var nuevo = {}, esta = {}, fin; llega.forEach(function (x) { if (x && typeof x === "object" && x.id != null) nuevo[String(x.id)] = x; }); viva.forEach(function (x) { if (x) esta[String(x.id)] = 1; });
    var altas = llega.filter(function (x) { return x && typeof x === "object" && x.id != null && !esta[String(x.id)]; });
    if (p.key === "regSol") {
      var pone = epiSolicitudes_(altas, viva); fin = pone.concat(viva);
      altas.slice(1).forEach(function (s) { no.push(String(s.id)); });
      if (L.nivel) viva.forEach(function (x) { var n = x && nuevo[String(x.id)]; if (n && epiCambia_(n, x)) no.push(String(x.id)); });
    }
    else if (p.key === "nomAjustes") { fin = viva; no = llega.map(function (x) { return String(x && x.id); }); }   // los ajustes de planilla los lleva el administrador principal
    else {
      var mio = function (a) { return !!a && L.mio(a.vendorEmail, a.vendorName); };
      no = (Array.isArray(p.borrar) ? p.borrar : []).map(String).filter(function (id) { return esta[id]; });   // quitar un adelanto es del administrador principal
      fin = viva.map(function (a) {
        var n = a && nuevo[String(a.id)]; if (!n) return a;
        var q = mio(a) && !n._r ? epiAdelantoMio_(a, n, enDocs[String(a.id)]) : a;
        if (q.status === "por_depositar" && a.status === "por_firmar") n = Object.assign({}, n, { firmadoEn: q.firmadoEn, docs: q.docs });   // la fecha y el certificado los pone Docs
        if (epiCambia_(n, q)) no.push(String(a.id)); return q;
      }).concat(altas.map(function (n) {
        var q = mio(n) && !n._r ? epiAdelantoNuevo_(n) : null;
        if (q && !epiCambia_(n, q)) return q;   // si pide más de lo suyo, no se crea a medias
        no.push(String(n.id)); return null;
      }).filter(function (q) { return q; }));
    }
    if (JSON.stringify(fin) !== JSON.stringify(viva)) saveConfigPlano_(p.key, fin, opts);
    if (!no.length) return { saved: true, soloMio: true };
    var r = { saved: false, soloMio: true, descartados: no, motivo: "Eso lo cambia el administrador principal. No se guardó." };
    if (p.key === "adelantos") r.vivos = fin.filter(function (a) { return a && no.indexOf(String(a.id)) >= 0; }).map(function (a) { return epiAdelantoPara_(a, L); }).filter(function (a) { return a; });
    return r;
  } finally { lock.releaseLock(); }
}
/* El formulario público de registro solo agrega su solicitud. */
var EPI_SOL_CAMPOS_ = ["id", "perfil", "perfilLabel", "fecha", "primerNombre", "segundoNombre", "primerApellido", "segundoApellido", "empresa", "email", "phone", "dpi", "nit", "direccion",
  "banco", "tipoCuenta", "cuenta", "titular", "servicios", "nota"];
function epiSolicitudes_(altas, viva) {
  return altas.slice(0, 1).filter(function (s) {
    return !viva.some(function (x) { return x && x.estado !== "rechazada" && epiCorreo_(x.email) === epiCorreo_(s.email); });
  }).map(function (s) {
    var o = {}; EPI_SOL_CAMPOS_.forEach(function (k) { if (s[k] != null) o[k] = String(s[k]).slice(0, k === "nota" ? 1500 : 200); });
    o.estado = "nueva"; o.createdAt = Date.now(); return o;
  });
}

/* guardarPagos de quien no recibe todo el historial: lo que ya está guardado queda como está en la hoja; entra lo nuevo.
   La respuesta trae solo lo que esa persona puede ver y lo que no quedó. Quitar un comprobante o su soporte es del
   administrador principal. */
function epiPagosDe_(p, ses) {
  if (!ses && !esRobot_(p)) throw new Error("session");
  var lista = epiVendors_(), L = epiConEquipo_(epiLector_(p, ses, lista), lista), props = getConfig({ slim: true }).props || [];
  if (L.nivel < 3) throw new Error("Los pagos los guarda un administrador.");
  var o = { borrar: p.borrar, quitarSoporte: p.quitarSoporte, porPagar: p.porPagar, revisa: function (l, ya) { return epiRevisarPagos_(l, ya, L.nivel === 4 ? p.revisados : [], lista, props); } };
  if (L.nivel === 4 || !Array.isArray(p.lista)) return pggGuardar_(p.lista, o);
  o = { parcial: true, porPagar: o.porPagar, revisa: o.revisa };
  var r = pggGuardar_(p.lista.filter(function (x) { return x && !x.nomina && !x.nomKey; }), o), tenia = {}, no = [];   // la planilla la genera el administrador principal, que recibe salarios y ajustes
  [].concat(p.borrar || [], p.quitarSoporte || []).forEach(function (id) { no.push(String(id)); });
  p.lista.forEach(function (x) { var g = x && r.ya[pggClave_(x)], v = g && epiPagoPara_(g, L); if (x && (g ? v && epiCambia_(pggLean_(x), v) : x._r || x.nomina || x.nomKey)) no.push(String(x.id)); });
  delete r.ya; delete r.revisar;   // la marca es para el administrador principal
  if (no.length) { r.guardado = false; r.descartados = (r.descartados || []).concat(no); r.motivo = (r.motivo ? r.motivo + "\n\n" : "") + "Eso lo cambia el administrador principal. No se guardó."; }
  p.lista.forEach(function (x) { tenia[pggClave_(x)] = 1; });
  r.recuperados = r.recuperados.filter(function (x) { return !tenia[pggClave_(x)]; }).map(function (x) { return epiPagoPara_(x, L); }).filter(function (x) { return x; });
  r.soportes = [];
  return r;
}

/* ═══ CORREOS QUE PIDE LA PANTALLA ═══
   Solo con sesión, solo los avisos que la app tiene, solo a correos del equipo o a los que el administrador puso en
   Notificaciones, y con un tope por persona. El robot y los avisos automáticos del servidor llaman a notify y siguen igual. */
var EPI_AVISOS_ = /^(programacion|programacionCambio|limpiezaCancelada|mantenimientoProgramado|ausencia|limpiezaAprobada|correccion(Inmediata|Futura|Atendida|Duda)|listaSupervision|ratingRevision|danoUrgente|solicitudAdelanto|adelanto(Firma|Firmado|Depositado)|comprobantePago|intercambio(Solicitud|Respuesta|Aceptado|Rechazado))$/;
var EPI_AVISOS_A_ = 60;       // destinatarios de un mismo aviso
var EPI_AVISOS_HORA_ = 200;   // correos por persona y hora: un día de rutas y pagos de todo el equipo cabe varias veces
function epiAviso_(p, ses) {
  if (esRobot_(p)) return notify(p);
  if (!ses) return { sent: 0, motivo: "sin sesión" };
  if (!EPI_AVISOS_.test(String(p.type))) throw new Error("Ese aviso no existe.");
  var cfg = getConfig({ slim: true }), lista = epiListaDe_(cfg), L = epiLector_(p, ses, lista), van = {}, va = [], fuera = 0;
  if (!L.nivel) throw new Error("Tu usuario no está en la lista del equipo.");
  lista.forEach(function (v) { if (v.active === false) return; [v.email, v.notifEmail].concat(v.prevEmails || []).forEach(function (e) { e = epiCorreo_(e); if (e) van[e] = e; }); });
  /* En un intercambio, la pantalla del equipo no conoce el correo de avisos de la otra persona: se pone aquí. */
  if (/^intercambio/.test(p.type)) lista.forEach(function (v) { if (v.active !== false && v.email && epiCorreo_(v.notifEmail)) van[epiCorreo_(v.email)] = epiCorreo_(v.notifEmail); });
  var pref = cfg.notifprefs || {}; Object.keys(pref).forEach(function (k) { String((pref[k] && pref[k].extra) || "").split(/[,;\s]+/).forEach(function (e) { e = epiCorreo_(e); if (e.indexOf("@") > 0 && !van[e]) van[e] = e; }); });
  var pide = (Array.isArray(p.to) ? p.to : [p.to]).filter(function (t) { return t; }), corta = Math.max(0, pide.length - EPI_AVISOS_A_);
  pide.slice(0, EPI_AVISOS_A_).forEach(function (t) { var e = van.hasOwnProperty(epiCorreo_(t)) && van[epiCorreo_(t)]; if (!e) { if (t) fuera++; } else if (va.indexOf(e) < 0) va.push(e); });
  if (!va.length) return { sent: 0, fuera: fuera, recortados: corta, motivo: "ese correo no es del equipo" };
  var datos = p.data && typeof p.data === "object" ? Object.assign({}, p.data) : {};
  if (datos.url && !/^https:\/\/([a-z0-9-]+\.)*spacioam\.com(\/|$)/i.test(String(datos.url))) delete datos.url;
  if (JSON.stringify(datos).length > 30000) throw new Error("El aviso es demasiado largo.");
  var c = CacheService.getScriptCache(), k = "avisos_" + String(ses.user_id || L.correo).slice(0, 100) + "_" + Math.floor(Date.now() / 3600000), n = Number(c.get(k) || 0);
  if (n + va.length > EPI_AVISOS_HORA_) {
    if (!c.get(k + "_t")) { c.put(k + "_t", "1", 3600); bitLog_("error", "Tope de avisos por hora: " + EPI_AVISOS_HORA_, L.correo); }
    throw new Error("Ya se mandaron muchos avisos en esta hora. Intenta más tarde.");
  }
  c.put(k, String(n + va.length), 3700);
  var r = notify({ to: va, type: p.type, data: datos });
  bitLog_("correo", "Aviso «" + p.type + "»: " + r.sent + (r.sent === 1 ? " correo" : " correos") + (fuera ? " · " + fuera + " sin enviar: no son del equipo" : "") + (corta ? " · " + corta + " sin enviar: pasan de " + EPI_AVISOS_A_ + " por aviso" : ""), L.correo);
  r.fuera = fuera; r.recortados = corta;
  if (corta) r.motivo = "se mandó a los primeros " + EPI_AVISOS_A_ + "; faltaron " + corta;
  return r;
}

/* ═══ BITÁCORA ═══
   La leen los administradores. El principal, entera; el secundario, sin nombres ni correos de las personas. */
function epiBitacora_(p, ses) {
  var lista = epiVendors_(), nivel = epiLector_(p, ses, lista).nivel, r;
  if (nivel < 3) throw new Error("La bitácora la ven los administradores.");
  r = bitLeer_(p.limit || 150); if (nivel === 4) return r;
  var nombres = []; lista.forEach(function (v) { [v.name, v.empresa, [v.primerNombre, v.primerApellido].filter(Boolean).join(" "), [v.primerNombre, v.segundoNombre, v.primerApellido, v.segundoApellido].filter(Boolean).join(" ")]
    .forEach(function (n) { n = String(n || "").replace(/\s+/g, " ").trim(); if (n.length > 2 && nombres.indexOf(n) < 0) nombres.push(n); }); });
  nombres.sort(function (a, b) { return b.length - a.length; });
  var rx = nombres.length ? new RegExp("(^|[^A-Za-zÀ-ÿ0-9])(" + nombres.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")(?![A-Za-zÀ-ÿ0-9])", "gi") : null;
  var limpia = function (t) { t = String(t || "").replace(/[^\s<>()"',;:]+@[^\s<>()"',;]+/g, "una persona"); return rx ? t.replace(rx, "$1una persona") : t; };
  r.eventos.forEach(function (e) { e.detalle = limpia(e.detalle); e.usuario = limpia(e.usuario); e.extra = ""; });
  return r;
}
