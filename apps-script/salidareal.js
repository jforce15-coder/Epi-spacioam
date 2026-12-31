/* ═══ SALIDA REAL (Juan, 31-dic-2026: «saber exactamente cuándo el huésped ya salió») ════════════════════════════════
   La cerradura no dice quién salió. Aquí se juntan las señales de cada apartamento que sale ese día y se decide el estado:
     hay_huesped  Hay huésped   alguien dijo que todavía hay una persona adentro
     ya_salio     Ya salió      lo escribió el huésped, lo avisó recepción o lo confirmó el equipo
     debio_salir  Debió salir   pasó su hora de salida y nadie ha dicho nada: es una suposición, nunca se muestra como «Ya salió»
     por_salir    Por salir     todavía no es su hora
   Gana la señal más fuerte (equipo › recepción › huésped › hora) y nunca se borra lo que dijo una persona: cada señal se
   agrega y srResolver_ las lee en orden. «Todavía hay alguien» del equipo le gana a la hora y al mensaje del huésped; solo
   recepción o el equipo lo cambian. Si alguien dijo «ya salió» y después el huésped escribe que sigue adentro, vuelve a «Hay huésped».
   La hora de salida es la aprobada por un administrador; si no, la de la reserva en Hospitable si es más tarde; si no, 11:00.

   INTERRUPTOR, apagado de fábrica: la propiedad EPI_SALIDA_REAL.
     sin ella o 0 · no guarda ni enseña nada     ensayo · guarda, y solo lo ven el administrador principal y el robot del Hub
     solo:<id de ficha> · como «ensayo», y además esa persona, con su pantalla de hoy «La ruta»: para empezar con una sola.
                          Si esa ficha no existe o está inactiva, queda apagado
     1 · lo ven también el equipo (los apartamentos de su ruta), supervisión y administración
   La pantalla «La ruta» (app.jsx) sale con este mismo interruptor: getConfig le dice a cada quien si le toca (srPantalla_).
   En ningún caso se le avisa a nadie: los avisos son otra rebanada (specs/2026-12-31-epi-app-limpieza).

   QUIÉN PUEDE QUÉ lo decide el servidor en srAccion_, con la sesión (epiLector_, lecturas.js) o la llave del robot. Lo que
   sale es el apartamento, el estado con su texto fijo y la hora: nunca un nombre, un mensaje ni un código.
   Hoja «SalidaReal»: una fila por apartamento y día, 60 días. Check con dobles: .github/salida-real.js. */
var SR_PROP_ = "EPI_SALIDA_REAL";
var SR_HOJA_ = "SalidaReal";
var SR_HORA_ = "11:00", SR_HORA_MAX_ = "20:00";   // la hora de salida de siempre, y la más tarde que se acepta
var SR_DIAS_ = 60, SR_MAX_ = 200;                  // cuánto se guarda, y señales por apartamento y día
/* Cada señal: quién la dice y quién la puede mandar («robot» = el Hub · 3 = administración o el Hub · «ruta» = quien tiene ahí su limpieza). */
var SR_SENALES_ = {
  salio:       { de: "huesped",   pide: "robot", sale: true },
  adentro:     { de: "huesped",   pide: "robot", sale: false },
  recepcion:   { de: "recepcion", pide: 3,       sale: true },
  vacio:       { de: "equipo",    pide: "ruta",  sale: true },
  hay_alguien: { de: "equipo",    pide: "ruta",  sale: false },
  hora:        { de: "admin",     pide: 3 }
};
var SR_MAX_HUESPED_ = 50;                          // lo del huésped lleva su propio cupo, aparte del equipo y de recepción
var SR_RED_MS_ = 30000;   // lo que puede tardar un pedido en llegar
var SR_FUERZA_ = { equipo: 3, recepcion: 2, huesped: 1 };
var SR_TEXTO_ = { huesped: "El huésped escribió que ya salió: toca antes de entrar", recepcion: "Lo avisó recepción", equipo: "Lo confirmó el equipo",
  debio_salir: "Ya pasó la hora de salida: toca antes de entrar", hay_huesped: "Todavía hay alguien", por_salir: "Sale hoy" };

function srProp_() {   // lo escrito en el interruptor; otra cosa es apagado
  var v = String(PropertiesService.getScriptProperties().getProperty(SR_PROP_) || "").trim().toLowerCase();
  return /^(1|ensayo|solo:\S+)$/.test(v) ? v : "";
}
/* El interruptor se lee una vez y vale para toda la lista: leerlo por ficha gasta el cupo de Propiedades y tarda. */
function srEsSolo_() { var id = srProp_().slice(5); return function (v) { return v.active !== false && String(v.id).toLowerCase() === id; }; }
function srModo_(vendors) {
  var v = srProp_();
  if (!/^solo:/.test(v)) return v === "1" ? "encendido" : v;
  return (vendors || epiListaDe_(getConfig({ slim: true }))).some(srEsSolo_()) ? "piloto" : "";   // un id mal escrito no enciende nada
}
/* ¿Esta persona la ve? La misma regla para leer, para anotar y para que salga la pantalla. */
function srPuede_(modo, L) {
  if (!modo || !(L.nivel >= 1)) return false;
  if (L.nivel === 4 || modo === "encendido") return true;
  return modo === "piloto" && L.propias.some(srEsSolo_());
}
/* getConfig lo pregunta al abrir la app: si es sí, quien limpia ve «La ruta» en su inicio. Apagada, nadie. */
function srPantalla_(p, ses, vendors) {
  try { var modo = srModo_(vendors); return !!(modo && ses) && !srInactiva_(ses, vendors) && srPuede_(modo, epiLector_(p, ses, vendors)); }
  catch (e) { console.error("srPantalla_: " + e); return false; }   // nunca tumba la carga de la app
}

/* ── Puras: sin hoja ni reloj ── */
function srHoraOk_(h) { return typeof h === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(h) && h >= "06:00" && h <= SR_HORA_MAX_ ? h : ""; }
function srMs_(fecha, hora) { return Date.parse(fecha + "T" + hora + ":00-06:00"); }
/* La hora de salida que trae la reserva de Hospitable, solo si es más tarde que la de siempre. "" si no. */
function srHoraDeReserva_(r) {
  var v = String((r && (r.check_out || r.departure_date || (r.dates && r.dates.checkout))) || ""), m = v.match(/T(\d\d:\d\d)/);
  if (!m) return "";
  var h = /(Z|[+-]\d\d:?\d\d)$/.test(v) && !isNaN(Date.parse(v)) ? Utilities.formatDate(new Date(v), "GMT-6", "HH:mm") : m[1];
  return h > SR_HORA_ ? srHoraOk_(h) : "";
}
/* La sincronización de reservas (syncReservas) apunta aquí las salidas tarde de hoy y los 3 días que siguen. No van en la copia
   de reservas, que la lee toda la app: van en su propia propiedad. Apagada, no hace nada. */
var SR_HORAS_PROP_ = "EPI_SALIDA_HORAS", SR_HORAS_ = {};
function srHoraApunta_(propiedad, fecha, r) {
  var h = srHoraDeReserva_(r), c = srClave_(fecha, nk_(propiedad));
  if (h && (!SR_HORAS_[c] || h > SR_HORAS_[c])) SR_HORAS_[c] = h;
}
function srHorasGuardar_() {
  var m = {}, l = SR_HORAS_; SR_HORAS_ = {};
  try {
    if (!srModo_()) return;
    var hoy = mantHoy_(), fin = mantSumarDias_(hoy, 3);
    Object.keys(l).forEach(function (c) { var f = c.slice(0, 10); if (f >= hoy && f <= fin) m[c] = l[c]; });
    PropertiesService.getScriptProperties().setProperty(SR_HORAS_PROP_, JSON.stringify(m));
  } catch (e) { console.error("srHorasGuardar_: " + e); }   // nunca tumba la sincronización
}
function srHoras_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(SR_HORAS_PROP_) || "{}") || {}; } catch (e) { return {}; } }
/* o = { fecha, hora: la de salida, senales: [{ que, ts }], ahora: ms } → { estado, de, ts, hora } */
function srResolver_(o) {
  var st = { estado: "", de: "", ts: 0 };
  (o.senales || []).filter(function (s) { return s && SR_SENALES_[s.que] && s.que !== "hora"; })
    .map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) { return a.s.ts - b.s.ts || a.i - b.i; })
    .forEach(function (x) {
      var d = SR_SENALES_[x.s.que], hay = st.estado === "hay_huesped";
      if (!d.sale) { st = { estado: "hay_huesped", de: hay && st.de === "equipo" ? "equipo" : d.de, ts: x.s.ts }; return; }
      if (hay && st.de === "equipo" && d.de === "huesped") return;                               // lo vio una persona: el mensaje no le gana
      if (st.estado === "ya_salio" && SR_FUERZA_[st.de] >= SR_FUERZA_[d.de]) return;              // se queda la más fuerte, y la primera
      st = { estado: "ya_salio", de: d.de, ts: x.s.ts };
    });
  var limite = srMs_(o.fecha, o.hora), paso = o.ahora >= limite;
  /* El huésped escribió que seguía adentro antes de su hora: pasada la hora es la misma suposición de siempre. */
  if (st.estado === "hay_huesped" && st.de === "huesped" && paso && st.ts < limite) st.estado = "";
  if (!st.estado) return { estado: paso ? "debio_salir" : "por_salir", de: "", ts: limite, hora: o.hora };
  return { estado: st.estado, de: st.de, ts: st.ts, hora: Utilities.formatDate(new Date(st.ts), "GMT-6", "HH:mm") };
}
/* Lo único que sale hacia una pantalla. */
function srVista_(propiedad, r) {
  return { propiedad: propiedad, estado: r.estado, texto: r.estado === "ya_salio" ? SR_TEXTO_[r.de] : SR_TEXTO_[r.estado], hora: r.hora };
}
/* Los apartamentos que salen ese día según la copia de reservas: { <apartamento>: { propiedad, hora } }. */
function srSalidas_(reservas, fecha, horas) {
  var out = Object.create(null);   // sin nada heredado: solo existe lo que se le pone
  (reservas || []).forEach(function (r) {
    if (!r || String(r.checkOut || "").slice(0, 10) !== fecha || !String(r.propiedad || "").trim()) return;
    var k = nk_(r.propiedad);
    out[k] = { propiedad: r.propiedad, hora: srHoraOk_(horas[srClave_(fecha, k)]) || SR_HORA_ };
  });
  return out;
}
/* Los apartamentos donde esa persona tiene una limpieza ese día, ya en su ruta (ni cancelada ni una tentativa sin avisar). */
function srRuta_(schedules, vendors, fichas, fecha) {
  var ids = Object.create(null), out = Object.create(null);
  (fichas || []).forEach(function (v) { ids[String(v.id)] = 1; });
  (schedules || []).forEach(function (s) {
    if (!s || String(s.fecha || "").slice(0, 10) !== fecha || trabajoCancelado_(s) || !llegEsLimpieza_(s)) return;
    if (String(s.estado || "") === "tentativa" && !s.notificadoEn) return;
    var f = fichaDe_(s, vendors); if (f && ids[String(f.id)]) out[nk_(s.propiedad)] = 1;
  });
  return out;
}

/* ── La hoja: [clave, json]. Leer nunca la crea. ── */
function srLibro_(crear) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(SR_HOJA_);
  if (!sh && crear) { sh = ss.insertSheet(SR_HOJA_); sh.appendRow(["clave", "json"]); sh.setFrozenRows(1); }
  return sh;
}
function srFilas_(sh) {
  return (sh ? sh.getDataRange().getValues() : []).slice(1).map(function (f, i) {
    var o = null; try { o = JSON.parse(String(f[1] || "")); } catch (e) {}
    return { fila: i + 2, clave: String(f[0] || ""), o: o && Array.isArray(o.senales) ? o : null };
  });
}
function srClave_(fecha, k) { return fecha + "|" + k; }
/* La hora de salida que vale: la última aprobada; si no, la de la reserva. */
function srHoraVale_(o, deReserva) {
  var h = ((o && o.senales) || []).filter(function (s) { return s.que === "hora" && srHoraOk_(s.hora); }).pop();
  return h ? h.hora : deReserva;
}

/* ¿Todas sus fichas están inactivas? Las de su correo; si no hay, la que quedó anotada para su número de usuario (epiRecordarFicha_) o
   las que lo tienen como correo anterior o de avisos. */
function srInactiva_(ses, vendors) {
  var m = epiCorreo_(ses && ses.email); if (!m) return false;
  var si = vendors.filter(function (v) { return epiCorreo_(v.email) === m; });
  if (!si.length && ses.user_id) {
    var nota = PropertiesService.getScriptProperties().getProperty(epiFichaKey_(ses));
    if (nota) si = vendors.filter(function (v) { return String(v.id) + "|" + epiCorreo_(v.email) === nota; });
  }
  if (!si.length) si = vendors.filter(function (v) { return [v.notifEmail].concat(v.prevEmails || []).some(function (e) { return epiCorreo_(e) === m; }); });
  return si.length > 0 && si.every(function (v) { return v.active === false; });
}

/* ── Las dos acciones ── */
function srAccion_(p, ses) {
  var no = function (e) { return { ok: false, error: e }; }, robot = esRobot_(p);
  if (!ses && !robot) return no("sesion");
  if (!srProp_()) return no("apagado");
  var cfg = getConfig({ slim: true }), vendors = epiListaDe_(cfg), modo = srModo_(vendors);
  if (!modo) return no("apagado");
  var L = epiLector_(p, ses, vendors);
  if (ses && srInactiva_(ses, vendors)) return no("permiso");   // una ficha inactiva no lee ni anota, tenga el papel que tenga
  if (!srPuede_(modo, L)) return no(modo !== "encendido" && L.nivel ? "apagado" : "permiso");   // en ensayo o con una sola persona, para los demás no existe
  var hoy = Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"), fecha = p.fecha == null || p.fecha === "" ? hoy : String(p.fecha);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(srMs_(fecha, SR_HORA_))) return no("fecha");
  var salen = srSalidas_(cfg.reservas, fecha, srHoras_()), ruta = L.nivel === 1 || L.propias.length ? srRuta_(cfg.schedules, vendors, L.propias, fecha) : null;
  return p.action === "salidaRealAnotar" ? srAnotar_(p, ses, robot, modo, L, fecha, hoy, salen, ruta, vendors) : srLeer_(modo, fecha, salen, ruta, L.nivel === 1);
}
/* ruta: los apartamentos de quien pregunta, con o sin salida; así su pantalla nota si le cambiaron una limpieza. */
function srLeer_(modo, fecha, salen, ruta, soloRuta) {
  var m = {}, ahora = Date.now();
  srFilas_(srLibro_(false)).forEach(function (x) { if (x.o) m[x.clave] = x.o; });
  var l = Object.keys(salen).filter(function (k) { return !soloRuta || ruta[k]; }).sort().map(function (k) {
    var o = m[srClave_(fecha, k)];
    return srVista_(salen[k].propiedad, srResolver_({ fecha: fecha, hora: srHoraVale_(o, salen[k].hora), senales: o && o.senales, ahora: ahora }));
  });
  var r = { ok: true, modo: modo, fecha: fecha, salidas: l };
  if (ruta) r.ruta = Object.keys(ruta).sort();
  return r;
}
function srAnotar_(p, ses, robot, modo, L, fecha, hoy, salen, ruta, vendors) {
  var no = function (e) { return { ok: false, error: e }; };
  var d = typeof p.senal === "string" && SR_SENALES_.hasOwnProperty(p.senal) ? SR_SENALES_[p.senal] : null, k = nk_(p.propiedad), ahora = Date.now();
  if (!d) return no("senal");
  if (d.pide === "robot" ? !robot : d.pide === 3 ? !(L.nivel >= 3) : !ses) return no("permiso");
  if (d.pide === "ruta") {   // lo dice una persona que está ahí: cuenta su sesión, venga o no la llave del robot
    var yo = robot ? epiLector_({}, ses, vendors) : L;
    if (!(yo.nivel >= 1) || (yo.nivel === 1 && !(ruta && ruta[k]))) return no("permiso");
  }
  if (p.senal === "hora" ? fecha < hoy : fecha !== hoy) return no("fecha");
  if (!salen[k]) return no("sin_salida");
  var s = { que: p.senal, ts: ahora };
  if (p.senal === "hora") { s.hora = srHoraOk_(p.hora); if (!s.hora) return no("hora"); }
  if (d.de === "huesped" && p.ts != null) {   // cuándo lo escribió, no cuándo llegó
    var t = Number(p.ts);
    if (!(t > 0) || t > ahora + 120000 || Utilities.formatDate(new Date(t), "GMT-6", "yyyy-MM-dd") !== fecha) return no("fecha");
    s.ts = Math.min(t, ahora);
  }
  if (d.pide === "ruta" && p.hace != null) {   // lo tocó sin señal y llega después: hace cuántos ms fue (el reloj del teléfono puede estar mal)
    var g = Number(p.hace);
    if (!(g >= 0) || !isFinite(g) || Utilities.formatDate(new Date(ahora - g), "GMT-6", "yyyy-MM-dd") !== fecha) return no("fecha");
    s.ts = ahora - Math.round(g);
  }
  if (!robot && L.propias.length === 1) s.por = String(L.propias[0].id);   // quién lo dijo: se guarda y no sale
  return mantConLock_(function () {
    var sh = srLibro_(true), filas = srFilas_(sh), c = srClave_(fecha, k), x = filas.filter(function (f) { return f.clave === c; })[0];
    if (x && !x.o) return no("fila");   // no se puede leer: no se pisa
    var o = x ? x.o : { fecha: fecha, propiedad: salen[k].propiedad, senales: [] }, hora = srHoraVale_(o, salen[k].hora);
    /* La anterior es la de la hora de antes, no la última que llegó: algo tocado sin señal puede llegar después de algo más nuevo. */
    /* Dos toques seguidos de una persona llegan en el orden en que los tocó: si uno tardó más en llegar, los segundos de red no los
       cruzan. Con más diferencia es algo viejo que otro aparato tenía guardado: se queda con su hora y no le gana a lo nuevo. */
    if (s.por) s.ts = o.senales.reduce(function (t, z) { return z.por === s.por && z.ts >= s.ts && z.ts - s.ts <= SR_RED_MS_ ? Math.max(t, z.ts + 1) : t; }, s.ts);
    var u = o.senales.reduce(function (m, z) { return z.ts <= s.ts && (!m || z.ts >= m.ts) ? z : m; }, null), ya = o.senales.some(function (z) { return z.que === s.que && z.ts === s.ts; }) || !!(u && u.que === s.que && u.hora === s.hora && d.de !== "huesped");   // repetir lo mismo no agrega nada; lo del huésped lleva la hora de su mensaje y puede llegar en otro orden
    var antes = srResolver_({ fecha: fecha, hora: hora, senales: o.senales, ahora: ahora });
    if (!ya) {
      var delHuesped = function (z) { return !!(z && SR_SENALES_[z.que] && SR_SENALES_[z.que].de === "huesped"); };
      if (d.de !== "huesped" && o.senales.filter(function (z) { return !delHuesped(z); }).length >= SR_MAX_ - (d.de === "equipo" ? 100 : 0)) return no("demasiadas");   // tocar muchas veces no deja sin lugar a los demás
      o.senales.push(s);
      if (d.de === "huesped") {   // pasado su cupo se suelta lo más viejo que escribió: siempre queda lo último
        var suyas = o.senales.filter(delHuesped).sort(function (a, b) { return a.ts - b.ts; }), sobran = suyas.slice(0, Math.max(0, suyas.length - SR_MAX_HUESPED_));
        o.senales = o.senales.filter(function (z) { return sobran.indexOf(z) < 0; });
      }
      if (x) sh.getRange(x.fila, 2).setValue(hojaTexto_(JSON.stringify(o)));
      else { sh.appendRow(hojaFila_([c, JSON.stringify(o)])); srLimpiar_(sh, filas, hoy); }
    }
    var r = srResolver_({ fecha: fecha, hora: srHoraVale_(o, salen[k].hora), senales: o.senales, ahora: ahora });
    return { ok: true, modo: modo, ya: ya, cambio: r.estado !== antes.estado, salida: srVista_(salen[k].propiedad, r) };
  });
}
/* Las filas de arriba con más de 60 días (la hoja va en orden de llegada). Solo toca filas que ella misma escribió. */
function srLimpiar_(sh, filas, hoy) {
  var corte = mantSumarDias_(hoy, -SR_DIAS_), n = 0;
  while (n < filas.length && /^\d{4}-\d{2}-\d{2}\|/.test(filas[n].clave) && filas[n].clave.slice(0, 10) < corte) n++;
  if (n) sh.deleteRows(2, n);
}
