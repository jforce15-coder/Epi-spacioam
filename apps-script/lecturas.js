/* ═══ QUÉ RECIBE CADA QUIEN AL LEER ═══════════════════════════════════════════════════════════
   getConfig entrega la configuración según el papel de la sesión. Es una lista de lo que SÍ va (campos de la ficha y
   claves de Config): un campo o una clave nueva no llega a nadie más hasta agregarlo aquí.
   · Administrador principal y robot del Hub: todo, igual que siempre.
   · Cada persona: su propia ficha completa, sus adelantos y sus comprobantes de pago.
   · Administrador secundario: de los demás, además, teléfono, correos de avisos y tarifa (Programa y pagos), los
     comprobantes de trabajos y los montos de los adelantos (el descuento al pagar).
   · Sin sesión: lo que la pantalla necesita para pintar el programa. Ni adelantos, ni pagos, ni solicitudes.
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

/* Quién lee: { nivel, propias, otras }. nivel: 4 principal o robot · 3 secundario · 2 supervisión · 1 equipo · 0 sin sesión o fuera de Epi. */
function epiLector_(p, ses, lista) {
  if (esRobot_(p)) return { nivel: 4, propias: [], otras: [] };
  if (!ses) return { nivel: 0, propias: [], otras: [] };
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
function epiArr_(x) { if (typeof x === "string") { try { x = JSON.parse(x); } catch (e) { x = null; } } return Array.isArray(x) ? x : null; }

/* getConfig que pide internet. cfg = la configuración completa (sin contraseñas ni PIN). */
function epiCfgPara_(cfg, p, ses) {
  var lista = epiListaDe_(cfg), L = epiConEquipo_(epiLector_(p, ses, lista), lista);
  if (L.nivel === 4) return cfg;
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

/* Una lista que se puede guardar pero trae fichas recortadas: lo que esa pantalla no recibió sale de la ficha viva. */
function epiCompletar_(valor, lista) {
  var l = epiArr_(valor); if (!l || !l.some(function (v) { return v && v._r; })) return valor;
  var viva = {}; lista.forEach(function (v) { viva[String(v.id)] = v; });
  return l.map(function (v) {
    if (!v || !v._r) return v;
    var ve = EPI_FICHA_VE_[v._r] || EPI_FICHA_TODOS_, o = epiSolo_(v, ve.concat(["password"])), a = viva[String(v.id)];
    if (a) Object.keys(a).forEach(function (k) { if (ve.indexOf(k) < 0) o[k] = a[k]; });
    return o;
  });
}

/* Adelantos, ajustes de planilla y solicitudes que guarda alguien que no recibió la lista completa: lo suyo se pone sobre la
   lista viva y lo demás queda como está. */
var EPI_RX_PARTE_ = /^(adelantos|nomAjustes|regSol)$/;
function epiGuardarParte_(p, ses) {
  var llega = epiArr_(p.value); if (!llega) throw new Error("Guardado bloqueado: «" + p.key + "» debe ser una lista. No se tocó la hoja.");
  var equipo = epiVendors_(), L = epiConEquipo_(epiLector_(p, ses, equipo), equipo), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var fila = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Config").getDataRange().getValues().filter(function (f) { return f[0] === p.key; })[0];
    var viva = fila && fila[1] !== "" ? epiArr_(fila[1]) : [], opts = {};
    if (!viva) throw new Error("La lista guardada no se pudo leer. No se guardó nada: avísale al administrador principal.");
    var nuevo = {}, esta = {}, fin; llega.forEach(function (x) { if (x && typeof x === "object" && x.id != null) nuevo[String(x.id)] = x; }); viva.forEach(function (x) { if (x) esta[String(x.id)] = 1; });
    var altas = llega.filter(function (x) { return x && typeof x === "object" && x.id != null && !esta[String(x.id)]; });
    if (p.key === "regSol") fin = epiSolicitudes_(altas, viva).concat(viva);
    else if (p.key === "nomAjustes") fin = viva;   // los ajustes de planilla los lleva el administrador principal
    else {
      var mio = function (a) { return !!a && L.mio(a.vendorEmail, a.vendorName); }, quita = {};
      (Array.isArray(p.borrar) ? p.borrar : []).forEach(function (id) { quita[String(id)] = 1; });
      opts.borrar = viva.filter(function (a) { return mio(a) && quita[String(a.id)] && !nuevo[String(a.id)]; }).map(function (a) { return a.id; });
      fin = viva.filter(function (a) { return !a || opts.borrar.indexOf(a.id) < 0; }).map(function (a) { var n = mio(a) && nuevo[String(a.id)]; return n && !n._r ? n : a; })
        .concat(altas.filter(function (a) { return mio(a) && !a._r; }));
    }
    if (JSON.stringify(fin) !== JSON.stringify(viva)) saveConfigPlano_(p.key, fin, opts);
    return { saved: true, soloMio: true };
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
   La respuesta trae solo lo que esa persona puede ver. */
function epiPagosDe_(p, ses) {
  var o = { borrar: p.borrar, quitarSoporte: p.quitarSoporte }, lista = epiVendors_(), L = epiConEquipo_(epiLector_(p, ses, lista), lista);
  if (L.nivel === 4 || !Array.isArray(p.lista)) return pggGuardar_(p.lista, o);
  o.parcial = true;
  var r = pggGuardar_(p.lista.filter(function (x) { return x && !x.nomina && !x.nomKey; }), o), tenia = {};   // la planilla la genera el administrador principal, que recibe salarios y ajustes
  p.lista.forEach(function (x) { tenia[pggClave_(x)] = 1; });
  r.recuperados = r.recuperados.filter(function (x) { return !tenia[pggClave_(x)]; }).map(function (x) { return epiPagoPara_(x, L); }).filter(function (x) { return x; });
  r.soportes = [];
  return r;
}

/* ═══ CORREOS QUE PIDE LA PANTALLA ═══
   Solo con sesión, solo los avisos que la app tiene, solo a correos del equipo o a los que el administrador puso en
   Notificaciones, y con un tope por persona. El robot y los avisos automáticos del servidor llaman a notify y siguen igual. */
var EPI_AVISOS_ = /^(programacion|programacionCambio|limpiezaCancelada|mantenimientoProgramado|ausencia|limpiezaAprobada|correccion(Inmediata|Futura|Atendida|Duda)|listaSupervision|ratingRevision|danoUrgente|solicitudAdelanto|adelanto(Firma|Firmado|Depositado)|comprobantePago|intercambio(Solicitud|Respuesta|Aceptado|Rechazado))$/;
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
  (Array.isArray(p.to) ? p.to : [p.to]).slice(0, 60).forEach(function (t) { var e = van.hasOwnProperty(epiCorreo_(t)) && van[epiCorreo_(t)]; if (!e) { if (t) fuera++; } else if (va.indexOf(e) < 0) va.push(e); });
  if (!va.length) return { sent: 0, fuera: fuera, motivo: "ese correo no es del equipo" };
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
  bitLog_("correo", "Aviso «" + p.type + "»: " + r.sent + (r.sent === 1 ? " correo" : " correos") + (fuera ? " · " + fuera + " sin enviar: no son del equipo" : ""), L.correo);
  r.fuera = fuera; return r;
}
