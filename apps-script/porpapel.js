/* ═══ QUIÉN GUARDA QUÉ EN LA CONFIGURACIÓN ═══════════════════════════════════════════════════
   saveConfigDe_ (permisos.js) pasa por aquí todo lo que no es la lista del equipo, los adelantos ni la planilla.
   · Administrador de Epi (nivel 3 o más, epiLector_) y el robot del Hub: todo, igual que siempre.
   · Los demás: solo las cuatro listas que su pantalla usa. La pantalla manda la lista completa y de ahí se toma lo suyo,
     puesto sobre la lista viva. Lo de los demás, lo viejo y lo que falte no se toca:
       - schedules: lo que se mueve en un intercambio que ya aceptaron los dos, y sus visitas (puedeVisitas).
       - ausencias: avisos nuevos, siempre pendientes.   - swaps: pedir un intercambio y contestarlo.   - feedback: agregar.
     schedvers: el servidor anota la versión cuando cambia el programa; la que manda la pantalla no se escribe.
   · Cualquier otra clave, también una que nazca después, es de un administrador.
   · Sin sesión no se llega aquí (epiPideSesion_, permisos.js).
   · «Guardado» solo si quedó: un cambio del programa que no es de quien lo manda se contesta con el motivo.
   Revisión: .github/lista-por-papel.js
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_CFG_EQUIPO_ = { schedules: epiProgramaMio_, ausencias: epiAusenciasMias_, swaps: epiCambiosMios_, feedback: epiComentariosMios_ };
var EPI_NO_GUARDA_ = "Eso lo cambia un administrador de Epi. No se guardó nada.";
var EPI_ID_ = /^[A-Za-z0-9_\-]{1,60}$/;

function epiGuardarPorPapel_(p, ses, opts) {
  if (esRobot_(p)) return saveConfig(p.key, p.value, opts);
  var equipo = epiVendors_(), L = epiLector_(p, ses, equipo);
  if (L.nivel >= 3) return saveConfig(p.key, p.value, opts);
  if (!L.nivel && !L.otras.length) throw new Error("Tu usuario no está en la lista del equipo de Epi. No se guardó nada.");
  if (p.key === "schedvers") return { saved: true, soloMio: true, hist: svRead_() };
  var une = Object.prototype.hasOwnProperty.call(EPI_CFG_EQUIPO_, p.key) && EPI_CFG_EQUIPO_[p.key];
  if (!une) throw new Error(EPI_NO_GUARDA_);
  var llega = epiArr_(p.value); if (!llega) throw new Error("Guardado bloqueado: «" + p.key + "» debe ser una lista. No se guardó nada.");
  var esProg = p.key === "schedules", yo = epiSoyYo_(L, equipo), antes, fin, lock = LockService.getScriptLock(); lock.waitLock(20000);
  llega = llega.filter(function (x) { return x && typeof x === "object" && x.id != null && (esProg || EPI_ID_.test(String(x.id))); });   // el programa puede tener ids de otra forma: se comparan con los vivos
  try {
    antes = esProg ? schedRead_() : epiListaViva_(p.key);
    fin = une(llega, antes, yo);
    if (fin !== antes) { if (esProg) { schedFilas_(schedSheet_(), fin); cacheBump_(); } else saveConfigPlano_(p.key, fin, {}); }
  } finally { lock.releaseLock(); }
  if (fin === antes && yo.motivo) throw new Error(yo.motivo);
  if (esProg && fin !== antes) { try { svRegistrarSrv_(antes, fin, "Cambio del equipo", yo.nombre); } catch (e) { console.warn("epiGuardarPorPapel_: " + e); } }
  return { saved: true, soloMio: true, guardado: fin !== antes };
}
/* Quién guarda: sus fichas y cómo reconocer lo suyo. */
function epiSoyYo_(L, equipo) {
  var mias = L.propias.length ? L.propias : L.otras;
  var correos = function (v) { return [v.email, v.notifEmail].concat(v.prevEmails || []).map(epiCorreo_).filter(Boolean); };
  return { correo: epiCorreo_((mias[0] || {}).email), nombre: String((mias[0] || {}).name || "Equipo"),
    soy: function (correo) { correo = epiCorreo_(correo); return !!correo && mias.some(function (v) { return correos(v).indexOf(correo) >= 0; }); },
    ficha: function (correo) { correo = epiCorreo_(correo); return (correo && mias.filter(function (v) { return correos(v).indexOf(correo) >= 0; })[0]) || null; },
    activo: function (correo) { correo = epiCorreo_(correo); return (correo && equipo.filter(function (v) { return v && v.active !== false && epiCorreo_(v.email) === correo; })[0]) || null; },
    es: function (s, v) { return !!v && (String(s.vendorId || "") === String(v.id) || correos(v).indexOf(epiCorreo_(s.vendorEmail)) >= 0); } };
}
/* Lo que llega y todavía no está, hasta «max». Solo los campos nombrados, como texto corto. */
function epiNuevos_(llega, viva, max) {
  var hay = {}; viva.forEach(function (x) { if (x) hay[String(x.id)] = 1; });
  return llega.filter(function (x) { var k = String(x.id); if (hay[k]) return false; hay[k] = 1; return true; }).slice(0, max);
}
function epiTexto_(x, n) { return String(x == null ? "" : x).slice(0, n); }
function epiDia_(x) { x = epiTexto_(x, 10); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : ""; }

function epiAusenciasMias_(llega, viva, yo) {
  var pone = epiNuevos_(llega.filter(function (a) { return yo.soy(a.vendorEmail) && epiDia_(a.fecha); }), viva, 5).map(function (a) {
    return { id: a.id, vendorEmail: epiCorreo_(a.vendorEmail), vendorNombre: epiTexto_(a.vendorNombre, 120), fecha: epiDia_(a.fecha), motivo: epiTexto_(a.motivo, 500), estado: "pendiente", createdAt: Number(a.createdAt) || Date.now() };
  });
  return pone.length ? pone.concat(viva) : viva;
}
function epiComentariosMios_(llega, viva, yo) {
  /* Los de los últimos dos días: una pantalla vieja no devuelve los que ya se quitaron. */
  var desde = Date.now() - 1728e5, pone = epiNuevos_(llega.filter(function (f) { return Number(f.id) > desde && f.mensaje; }), viva, 5).map(function (f) {
    return { id: Number(f.id), fecha: epiTexto_(f.fecha, 20), hora: epiTexto_(f.hora, 20), usuario: yo.correo, tipo: epiTexto_(f.tipo, 40), mensaje: epiTexto_(f.mensaje, 2000), visto: false };
  });
  return pone.length ? viva.concat(pone) : viva;
}
/* Un intercambio: lo pide quien cede (pendiente_recibe), contesta quien recibe (pendiente_origen) y lo cierra quien lo pidió,
   si queda al menos una de las que cede (o ya cambiada por ese mismo intercambio). */
function epiCedeAlgo_(sw, prog, yo) {
  var de = yo.activo(sw.fromEmail), a = yo.activo(sw.toEmail), son = {}; (sw.offer || []).forEach(function (i) { son[String(i)] = 1; });
  return prog.some(function (s) { return son[String(s.id)] && s.fecha === epiDia_(sw.fecha) && s.estado !== "cancelada" && (yo.es(s, de) || yo.es(s, a)); });
}
function epiCambiosMios_(llega, viva, yo) {
  var prog = null, suyas = function (ids, correo, fecha) {
    prog = prog || schedRead_(); var v = yo.activo(correo), pide = {}; (Array.isArray(ids) ? ids : []).forEach(function (i) { pide[String(i)] = 1; });
    return prog.filter(function (s) { return pide[String(s.id)] && s.fecha === fecha && s.estado !== "cancelada" && yo.es(s, v); });
  };
  var id = function (s) { return s.id; }, prop = function (s) { return s.propiedad; }, nombre = function (x) { return epiTexto_(x, 120); };
  var paso = function (sw, n) { var h = Array.isArray(n.historia) ? n.historia[n.historia.length - 1] : null; return (sw.historia || []).concat(h ? [{ ts: Date.now(), quien: nombre(h.quien), accion: epiTexto_(h.accion, 300) }] : []); };
  var porId = {}, toca = false; llega.forEach(function (n) { porId[String(n.id)] = n; });
  var fin = viva.map(function (sw) {
    var n = sw && porId[String(sw.id)]; if (!n || n.estado === sw.estado) return sw;
    var recibe = sw.estado === "pendiente_recibe" && yo.soy(sw.toEmail), origen = sw.estado === "pendiente_origen" && yo.soy(sw.fromEmail), o = null;
    if ((recibe || origen) && n.estado === "rechazada") o = { estado: "rechazada", rechazadaPor: n.rechazadaPor === "sistema" ? "sistema" : epiCorreo_(recibe ? sw.toEmail : sw.fromEmail), resueltoEn: Date.now() };
    else if (recibe && n.estado === "pendiente_origen") { var da = suyas(n.returnOffer, sw.toEmail, epiDia_(sw.fecha)); o = { estado: "pendiente_origen", returnOffer: da.map(id), returnProps: da.map(prop) }; }
    else if (origen && n.estado === "aceptada") { if (epiCedeAlgo_(sw, prog = prog || schedRead_(), yo)) o = { estado: "aceptada", resueltoEn: Date.now() }; else yo.motivo = "Esas limpiezas ya cambiaron en el programa y el intercambio no se cerró. Recházalo y pide otro si hace falta."; }
    if (!o) return sw; toca = true; return Object.assign({}, sw, o, { historia: paso(sw, n) });
  });
  var pone = epiNuevos_(llega.filter(function (n) { return n.estado === "pendiente_recibe" && yo.soy(n.fromEmail) && yo.activo(n.toEmail) && epiCorreo_(n.toEmail) !== epiCorreo_(n.fromEmail); }), viva, 3).map(function (n) {
    var da = suyas(n.offer, n.fromEmail, epiDia_(n.fecha)); if (!da.length) return null;
    return { id: n.id, createdAt: Date.now(), fecha: epiDia_(n.fecha), fromEmail: epiCorreo_(n.fromEmail), fromNombre: nombre(n.fromNombre), toEmail: epiCorreo_(n.toEmail), toNombre: nombre(n.toNombre),
      offer: da.map(id), offerProps: da.map(prop), returnOffer: [], returnProps: [], estado: "pendiente_recibe", historia: paso({}, n) };
  }).filter(Boolean);
  return toca || pone.length ? pone.concat(fin) : viva;
}
/* El programa: se mueven las limpiezas de un intercambio y entran las visitas propias. De la fila solo cambia de quién es. */
function epiProgramaMio_(llega, viva, yo) {
  var swaps = {}, toca = false, repite = false, porId = {}, hace = Date.now() - 6e5; llega.forEach(function (n) { porId[String(n.id)] = n; });
  epiListaViva_("swaps").forEach(function (sw) {   // la pantalla manda el programa y el cierre a la vez: vale el que llegue primero
    if (sw && yo.soy(sw.fromEmail) && (sw.estado === "pendiente_origen" || (sw.estado === "aceptada" && Number(sw.resueltoEn || 0) > hace)) && epiCedeAlgo_(sw, viva, yo)) swaps[String(sw.id)] = sw;
  });
  var fin = viva.map(function (s) {
    var n = porId[String(s.id)]; if (!n) return s;
    if (epiCorreo_(n.vendorEmail) === epiCorreo_(s.vendorEmail)) {   // ¿es un envío repetido de algo que ya quedó?
      var ya = swaps[String(n.deSwap || "")], vis = /^sc_vis_(\d+)/.exec(String(s.id));
      if ((ya && (ya.offer || []).concat(ya.returnOffer || []).map(String).indexOf(String(s.id)) >= 0) || (vis && Number(vis[1]) > hace && yo.ficha(s.vendorEmail))) repite = true;
      return s;
    }
    var sw = swaps[String(n.deSwap || "")]; if (!sw || s.fecha !== epiDia_(sw.fecha) || s.estado === "cancelada") return s;
    var da = (sw.offer || []).map(String).indexOf(String(s.id)) >= 0, vuelve = (sw.returnOffer || []).map(String).indexOf(String(s.id)) >= 0;
    var de = yo.activo(da ? sw.fromEmail : sw.toEmail), a = yo.activo(da ? sw.toEmail : sw.fromEmail);
    if ((!da && !vuelve) || !a || !yo.es(s, de)) return s;
    toca = true; return Object.assign({}, s, { vendorEmail: epiCorreo_(a.email), vendorId: a.id, motivo: "intercambio · de " + epiTexto_(da ? sw.fromNombre : sw.toNombre, 120), reajustada: true });
  });
  var hoy = Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"), casas = null, pone = epiNuevos_(llega.filter(function (n) {
    var v = n.origen === "visita" && n.tipo === "Visita" && EPI_ID_.test(String(n.id)) && epiDia_(n.fecha) >= hoy && yo.ficha(n.vendorEmail); return !!v && v.puedeVisitas === true;
  }), viva, 20).map(function (n) {
    if (!casas) { casas = {}; (epiListaViva_("props") || []).forEach(function (c) { if (c && c.name) casas[c.name] = c; }); }
    var c = casas[n.propiedad] || {}, v = yo.ficha(n.vendorEmail), o = {}; if (!epiTexto_(n.propiedad, 300).trim()) return null;   // si la casa ya no está en la lista, la visita queda sin código
    ["id", "key", "propiedad", "zona", "edificio", "unidad", "hora", "horaFin", "motivo", "nota", "danoId"].forEach(function (k) { o[k] = epiTexto_(n[k], 300); });
    return Object.assign(o, { fecha: epiDia_(n.fecha), habitaciones: parseInt(c.cuartos, 10) || 1, tipo: "Visita", entradaHoy: false, codigoAcceso: epiTexto_(c.codigoAcceso, 60), vendorId: v.id, vendorEmail: epiCorreo_(v.email),
      orden: Number(n.orden) || 1, estado: "confirmada", origen: "visita", generadoEn: hoy, notificadoEn: hoy });
  }).filter(Boolean);
  if (toca || pone.length) return fin.concat(pone);
  if (!repite && epiProgramaDistinto_(llega, viva)) yo.motivo = EPI_NO_GUARDA_;
  return viva;
}
/* ¿La lista que llega cambia, agrega o quita algo del programa? */
function epiProgramaDistinto_(llega, viva) {
  var esta = {}, vino = {}; viva.forEach(function (s) { esta[String(s.id)] = s; }); llega.forEach(function (n) { vino[String(n.id)] = 1; });
  return llega.some(function (n) { var s = esta[String(n.id)], m = Object.assign({}, n); delete m.deSwap; return !s || epiCambia_(m, s); }) || viva.some(function (s) { return !vino[String(s.id)]; });
}
