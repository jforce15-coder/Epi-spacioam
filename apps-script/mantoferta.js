/* ═══ MANTENIMIENTO EN DÍA DE SALIDA · OFERTA CON RELOJ (Epi como Oscar, paso 1 · T2, T3, T5 y parte de T4 y T6) ══════
   Juan (18-dic-2026): todo mantenimiento se programa en un día de salida
   (checkout), de 11:00 a 15:00, y le llega al técnico como una oferta con reloj: Quiero tomarlo · No puedo (y elige otra
   salida). Juan eligió cómo se ve la oferta en el banco: B · Tarjeta con barra, arriba de la ruta (1-ene-2027; EpiOfertas
   en app.jsx).

   Lo que quedaba en niebla lo eligió Claudio con la recomendación (pedido por Alma, CLAUDIO.md §4):
   · reloj de 30 min (10 min si es urgente) · primero al técnico con menos trabajos esa semana; empate → el interno
   · si dice «No puedo» sin otro día o se vence, pasa al siguiente; si nadie toma, el admin recibe «Nadie tomó» y en la
     corrida de las 6 pm el trabajo se vuelve a armar en la salida siguiente · «otro día» solo dentro de 7 días
   · solo los daños de los últimos 30 días se programan solos · varios daños del mismo apartamento van en un trabajo
   · aires, refrigeradoras y lavadoras van solo al proveedor de esa especialidad (vendor.especialidad); si no hay, el
     trabajo espera («espera_proveedor») y no se le ofrece a nadie más.

   APAGADO hasta que Juan lo encienda: hace falta EPI_MANT_AUTO = "1" y las dos llaves de OneSignal de Epi (pushepi.js).
   Lo dice una sola función, mantEncendido_: sin eso no se arma, no se ofrece, no se responde y no sale ningún aviso.
   La acción «mantPlan» enseña lo que armaría sin guardar ni avisar a nadie.

   QUIÉN PUEDE QUÉ lo decide el servidor en mantAccion_, con la sesión (epiLector_, lecturas.js): lo del técnico es solo
   para la ficha de quien trae la sesión y lo de administrar pide su papel. Lo que la pantalla diga de sí misma no cuenta.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var MANT_OFERTAS_SHEET_ = "Ofertas";
var MANT_RELOJ_MIN_ = 30;
var MANT_RELOJ_URGENTE_MIN_ = 10;
var MANT_DIAS_SALIDA_ = 7;
var MANT_DIAS_DANO_ = 30;
var MANT_HORA_INI_ = "11:00";
var MANT_HORA_FIN_ = "15:00";
var MANT_VIVAS_ = ["oferta", "tomada", "espera_proveedor", "nadie"];
/* Cada acción con lo que pide: «ficha» = la del técnico de mantenimiento que trae la sesión · 3 = administrador · 4 = principal. */
var MANT_PERSONA_ = ["ofertaUrgente", "pushPrueba"];   // mandan un aviso a un teléfono: las pide una persona administradora con su sesión, no el robot
var MANT_ACCIONES_ = { pushConfig: "ficha", pushRegistrar: "ficha", ofertasMias: "ficha", ofertaResponder: "ficha",
  ofertasAdmin: 3, ofertaUrgente: 3, mantPlan: 3, pushPrueba: 4 };

/* ── Puras (las prueba .github/mant-oferta.js) ───────────────────────────────────────────────────────────── */

function mantNorm_(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim();
}
function mantPartes_(nombre) {
  var s = String(nombre || "").trim();
  var p = s.split(/\s*[-\u2013\u2014]\s*/).filter(function (x) { return x !== ""; });
  if (p.length >= 3) return { zona: p[0], edificio: p[1], unidad: p.slice(2).join(" - ") };
  if (p.length === 2) return { zona: p[0], edificio: p[1], unidad: "" };
  return { zona: "", edificio: p[0] || s, unidad: "" };
}
function mantSumarDias_(ymd, n) {
  var d = new Date(String(ymd).slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function mantLunes_(ymd) {
  var d = new Date(String(ymd).slice(0, 10) + "T12:00:00Z"), w = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10);
}

/* Qué especialidad pide un daño por su texto: aire · refrigeradora · lavadora (incluye secadora) · "" (general). */
function mantEspecialidad_(texto) {
  var t = mantNorm_(texto);
  if (/\b(aire acondicionado|aires? acondicionados?|minisplit|mini split|a\/c|\bac\b|split)\b/.test(t) || /\baire\b/.test(t)) return "aire";
  if (/refri|refrigerador|nevera|congelador|freezer|frigorifico/.test(t)) return "refrigeradora";
  if (/lavadora|secadora|centrifug/.test(t)) return "lavadora";
  return "";
}

/* ¿Recibe trabajos de mantenimiento? Solo dos casos: una ficha interna de la categoría mantenimiento, o la que tiene la marca
   «recibeOfertas», que pone el administrador principal en Configuración › Equipo. Un proveedor externo siempre necesita la marca;
   la especialidad dice qué trabajos le tocan, no que los reciba. Es la misma regla de epiEsMant (app.jsx). */
function mantEsTecnico_(v) {
  if (!v || !v.id || v.active === false) return false;
  return v.recibeOfertas === true || (v.tipo === "interno" && mantNorm_(v.categoria).indexOf("mantenimiento") >= 0);
}
/* Los técnicos que pueden recibir una oferta: con correo; lo especializado, solo los de esa especialidad. */
function mantTecnicos_(vendors, especialidad) {
  return (vendors || []).filter(function (v) {
    return mantEsTecnico_(v) && !!v.email && String(v.especialidad || "").toLowerCase() === String(especialidad || "");
  });
}

/* Un texto que escribió una persona, sin correos, enlaces, teléfonos ni códigos: ni lo que sigue a una palabra de acceso
   (hasta 80 letras después y todos los números en fila), ni un grupo suelto de 4 dígitos o más, ni uno con # o *. Los saltos de
   línea se juntan primero, para que un código no quede separado de su palabra. */
var MANT_CODIGO_ = /\b(c[oó]digos?|codes?|claves?|pin(es)?|contraseñas?|password|passcode|accesos?|lock ?box|cajas? de (llaves?|seguridad)|cajita|candados?|combinaci[oó]n(es)?|teclados?|marcar|marque|marcas|digit(ar|e|a)|teclear?)(?![a-záéíóúñ])[^\d]{0,80}\d[\w#*]*([\s.,;:\/|\\_()-]*(([yoe]|al?)\s+)?[#*]?[a-z]{0,3}\d[\w#*]*)*/gi;
function mantTexto_(s, n) {
  return String(s || "").normalize("NFKC").replace(/\s+/g, " ")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "").replace(/https?:\/\/\S+/gi, "")
    .replace(MANT_CODIGO_, "")
    .replace(/[#*]+ ?\d[\d#*]*|\d[\d#*]*[#*]+/g, "")
    .replace(/\+?\d([\s().,\/|_-]{0,3}\d){3,}/g, "")
    .replace(/\s+/g, " ").trim().slice(0, n || 280);
}

/* Lo que dice una oferta (y su correo) de un daño: qué tipo de arreglo es, con palabras fijas. Nunca el texto que escribió la
   persona, que puede traer nombres; ese lo ve en Epi quien ya tiene permiso de ver el reporte. */
var MANT_TIPOS_ = [
  [/\baires?\b|minisplit|mini split|\bsplit\b|\ba\/c\b/, "Aire acondicionado"], [/refri|nevera|congelador|freezer|frigorifico/, "Refrigeradora"],
  [/lavadora|secadora|centrifug/, "Lavadora o secadora"], [/estufa|\bhornos?\b|hornilla|microondas|campana|cafetera|licuadora|tostador/, "Electrodoméstico de cocina"],
  [/inodoro|sanitario|retrete|tanque del bano/, "Inodoro"], [/agua caliente|calentador|\bboiler\b/, "Agua caliente"],
  [/gotea|goter|\bfugas?\b|tuberia|lavamanos|lavatrastos|fregadero|grifo|\bchorros?\b|regadera|ducha|drenaje|desague|tapad[oa]|\bllaves? (de|del) (agua|chorro|lavamanos|lavatrastos)/, "Plomería"],
  [/\bfocos?\b|bombill|lampara|\bluz\b|\bluces\b|electric|enchufe|tomacorriente|apagador|interruptor|\bbreaker\b|\bflipon/, "Luz o electricidad"],
  [/puerta|cerradura|chapa|cerrojo|bisagra|manija|candado/, "Puerta o cerradura"], [/ventana|vidrio|cristal|espejo|mosquitero/, "Ventana o vidrio"],
  [/cortina|persiana|blackout/, "Cortina o persiana"], [/pared|techo|pintura|humedad|filtracion|\bpisos?\b|azulejo|zocalo/, "Pared, techo o piso"],
  [/\bcamas?\b|sillon|sofa|\bmesas?\b|\bsillas?\b|mueble|gaveta|closet|gabinete|colchon|buro|estante/, "Mueble"],
  [/\btv\b|television|televisor|control remoto|internet|wi-?fi|router/, "Televisión o internet"], [/cucaracha|hormiga|plaga|insecto|roedor|raton/, "Plaga"]
];
function mantTipoDano_(texto) {
  var t = mantNorm_(texto);
  return MANT_TIPOS_.filter(function (x) { return x[0].test(t); }).map(function (x) { return x[1]; }).slice(0, 3).join(" · ") || "Daño reportado";
}

/* Las fotos de un daño que viajan en una oferta: hasta 3 y solo de Drive, donde Epi las guarda (uploadFile). */
function mantFotos_(l) {
  return (Array.isArray(l) ? l : []).map(String).filter(function (u) { return u.length < 300 && /^https:\/\/(drive\.google\.com|lh3\.googleusercontent\.com)\/[^\s"'<>\\]+$/.test(u); }).slice(0, 3);
}

/* El daño abierto que todavía no tiene trabajo: reporte de daños, no resuelto, no unido a otro, sin mantenimiento ni visita. */
function mantDanoAbierto_(r) {
  return !!(r && r.id && r.categoria === "Reporte de Daños" && r.dmgStatus !== "resuelto" && !r.dmgMergedInto && !r.mantProgramado && !r.visitaProgramada);
}

/* Arma las ofertas nuevas. o = { hoy, reps, reservas, ofertas, uuid }. Cada una con un número único (uuid). Devuelve { nuevas, sinSalida, viejos }.
   · un trabajo por apartamento y especialidad, en la primera salida después de hoy (máximo 7 días)
   · un daño que ya está en una oferta viva no se vuelve a armar; si nadie lo tomó, va a una salida posterior. */
function mantPlanear_(o) {
  var hoy = o.hoy, tope = mantSumarDias_(hoy, MANT_DIAS_SALIDA_), corteDano = mantSumarDias_(hoy, -MANT_DIAS_DANO_);
  var ocupado = {}, despuesDe = {};
  (o.ofertas || []).forEach(function (of) {
    (of.danos || []).forEach(function (d) {
      if (MANT_VIVAS_.indexOf(of.estado) >= 0) ocupado[String(d.id)] = 1;
      else if (of.motivo === "nadie" && (!despuesDe[d.id] || of.fecha > despuesDe[d.id])) despuesDe[String(d.id)] = of.fecha;
    });
  });
  var salidasDe = {};
  (o.reservas || []).forEach(function (r) {
    var co = String((r && r.checkOut) || "").slice(0, 10), k = mantNorm_(r && r.propiedad);
    if (!k || !co || co <= hoy || co > tope) return;
    (salidasDe[k] = salidasDe[k] || {})[co] = 1;
  });
  var grupos = {}, viejos = [], sinSalida = {};
  (o.reps || []).filter(mantDanoAbierto_).forEach(function (r) {
    if (ocupado[String(r.id)]) return;
    var f = String(r.fecha || "").slice(0, 10);
    if (f && f < corteDano) { viejos.push(String(r.id)); return; }
    var texto = [r.descripcion].concat((r.danios || []).map(function (d) { return (d && (d.desc + " " + (d.pieza || "") + " " + (d.reparacion || ""))) || ""; })).join(" ");
    var esp = mantEspecialidad_(texto), k = mantNorm_(r.propiedad), g = k + "|" + esp;
    var desde = despuesDe[String(r.id)] || hoy;
    var salidas = Object.keys(salidasDe[k] || {}).filter(function (x) { return x > desde; }).sort();
    if (!salidas.length) { sinSalida[r.propiedad] = 1; return; }
    if (!grupos[g]) grupos[g] = { propiedad: r.propiedad, especialidad: esp, salidas: salidas, danos: [] };
    else if (salidas[0] > grupos[g].salidas[0]) grupos[g].salidas = salidas;
    var fotos = [];
    (r.danios || []).forEach(function (d) { fotos = fotos.concat(mantFotos_(d && d.fotos)).slice(0, 3); });
    grupos[g].danos.push({ id: String(r.id), desc: mantTipoDano_(texto), fotos: fotos, fecha: f });
  });
  var nuevas = Object.keys(grupos).sort().map(function (g) {
    var x = grupos[g], p = mantPartes_(x.propiedad);
    return { id: "of_" + o.uuid(),
      estado: "oferta", propiedad: x.propiedad, zona: p.zona, edificio: p.edificio, unidad: p.unidad,
      fecha: x.salidas[0], hora: MANT_HORA_INI_, horaFin: MANT_HORA_FIN_, salidas: x.salidas.slice(0, 5),
      danos: x.danos, especialidad: x.especialidad, urgente: false, vendorId: "", ofrecidoA: [], venceEn: 0, historial: [] };
  });
  return { nuevas: nuevas, sinSalida: Object.keys(sinSalida).sort(), viejos: viejos };
}

/* Cuántos trabajos de mantenimiento tiene cada técnico en la semana de una fecha (ofertas tomadas + programación). */
function mantCargas_(fecha, ofertas, schedules) {
  var lun = mantLunes_(fecha), c = {};
  (ofertas || []).forEach(function (of) { if (of.estado === "tomada" && of.tomadaPor && mantLunes_(of.fecha) === lun) c[of.tomadaPor] = (c[of.tomadaPor] || 0) + 1; });
  (schedules || []).forEach(function (s) {
    if (!s || s.estado === "cancelada" || String(s.tipo || "") !== "Mantenimiento" || String(s.id || "").indexOf("sc_of_") === 0 || !s.vendorId) return;
    if (mantLunes_(s.fecha) === lun) c[s.vendorId] = (c[s.vendorId] || 0) + 1;
  });
  return c;
}

/* Anota un paso en el historial de una oferta: quedan los últimos 50. */
var MANT_HISTORIAL_ = 50;
function mantAnota_(of, x) { of.historial = (of.historial || []).concat([x]).slice(-MANT_HISTORIAL_); }

/* Ofrece el trabajo al siguiente técnico (o a todos, si es urgente). Cambia y devuelve la oferta; a quién avisar en «avisar». */
function mantOfrecer_(of, tecnicos, cargas, ahora) {
  of.ofrecidoA = of.ofrecidoA || [];
  if (!tecnicos.length) {
    of.estado = of.especialidad ? "espera_proveedor" : "nadie"; of.vendorId = ""; of.venceEn = 0;
    if (of.estado === "nadie") of.motivo = "nadie";
    mantAnota_(of, { t: ahora, que: of.estado });
    return { oferta: of, avisar: [] };
  }
  if (of.urgente) {
    of.estado = "oferta"; of.vendorId = "*"; of.venceEn = ahora + MANT_RELOJ_URGENTE_MIN_ * 60000;
    mantAnota_(of, { t: ahora, que: "urgente a todos" });
    return { oferta: of, avisar: tecnicos.map(function (v) { return String(v.id); }) };
  }
  var libres = tecnicos.filter(function (v) { return of.ofrecidoA.indexOf(String(v.id)) < 0; });
  libres.sort(function (a, b) {
    var ca = (cargas || {})[a.id] || 0, cb = (cargas || {})[b.id] || 0;
    if (ca !== cb) return ca - cb;
    var ia = a.tipo === "externo" ? 1 : 0, ib = b.tipo === "externo" ? 1 : 0;
    if (ia !== ib) return ia - ib;
    return String(a.id) < String(b.id) ? -1 : 1;
  });
  if (!libres.length) {
    of.estado = "nadie"; of.motivo = "nadie"; of.vendorId = ""; of.venceEn = 0;
    mantAnota_(of, { t: ahora, que: "nadie" });
    return { oferta: of, avisar: [] };
  }
  var v = libres[0];
  of.estado = "oferta"; of.vendorId = String(v.id); of.venceEn = ahora + MANT_RELOJ_MIN_ * 60000;
  of.ofrecidoA.push(String(v.id));
  mantAnota_(of, { t: ahora, que: "ofrecida", quien: String(v.id) });
  return { oferta: of, avisar: [String(v.id)] };
}

/* La respuesta del técnico. decision: toma · nopuedo. Con «nopuedo» y otra fecha de sus salidas, se queda con ese día.
   Devuelve { ok, oferta, siguiente } (siguiente = hay que ofrecerla a otro) o { ok:false, error }. */
function mantResponder_(of, vendorId, decision, fecha, ahora, idsTecnicos) {
  vendorId = String(vendorId || "");
  if (!of) return { ok: false, error: "no_existe" };
  if (of.estado === "tomada") return { ok: false, error: of.tomadaPor === vendorId ? "ya_es_tuyo" : "ya_lo_tomo_otro" };
  if (of.estado !== "oferta") return { ok: false, error: "ya_no_esta" };
  var esSuya = of.vendorId === vendorId || (of.vendorId === "*" && (idsTecnicos || []).indexOf(vendorId) >= 0);
  if (!esSuya) return { ok: false, error: "no_es_tuya" };
  if (of.venceEn && of.venceEn < ahora) return { ok: false, error: "vencida" };
  if (decision === "toma" || (decision === "nopuedo" && fecha)) {
    if (decision === "nopuedo") {
      if ((of.salidas || []).indexOf(fecha) < 0 || fecha === of.fecha) return { ok: false, error: "fecha" };
      mantAnota_(of, { t: ahora, que: "otro día", quien: vendorId, fecha: fecha });
      of.fecha = fecha;
    }
    of.estado = "tomada"; of.tomadaPor = vendorId; of.tomadaEn = ahora; of.venceEn = 0; of.vendorId = vendorId;
    mantAnota_(of, { t: ahora, que: "tomada", quien: vendorId });
    return { ok: true, oferta: of, siguiente: false };
  }
  if (decision === "nopuedo") {
    /* El «no puede» de una persona se anota una sola vez por oferta. */
    var ya = (of.historial || []).some(function (h) { return h && h.que === "no puede" && h.quien === vendorId; });
    if (!ya) mantAnota_(of, { t: ahora, que: "no puede", quien: vendorId });
    if (of.vendorId === "*") return { ok: true, oferta: of, siguiente: false, igual: ya };   // urgente: los demás la siguen viendo
    of.vendorId = ""; of.venceEn = 0;
    return { ok: true, oferta: of, siguiente: true };
  }
  return { ok: false, error: "decision" };
}

/* Lo que ve el técnico: el lugar, el día, el problema y el reloj. Nunca el código de acceso (lo ve en su Programa, como hoy,
   cuando el trabajo ya es suyo), a quién más se le ofreció, ni de qué reporte salió. */
function mantVistaTecnico_(of, vendorId) {
  return { id: of.id, estado: of.estado, propiedad: of.propiedad, zona: of.zona, edificio: of.edificio, unidad: of.unidad,
    fecha: of.fecha, hora: of.hora, horaFin: of.horaFin, salidas: of.salidas || [], urgente: !!of.urgente, venceEn: of.venceEn || 0,
    reloj: of.urgente ? MANT_RELOJ_URGENTE_MIN_ : MANT_RELOJ_MIN_,   // minutos: la barra de la tarjeta (epiBarra, app.jsx)
    danos: (of.danos || []).map(function (d) { return { desc: mantTexto_(d && d.desc) || "Daño reportado", fotos: mantFotos_(d && d.fotos) }; }),
    tuya: !!of.tomadaPor && of.tomadaPor === String(vendorId) };
}
/* Lo que ve quien administra: en qué va cada trabajo y con quién. */
function mantVistaAdmin_(of) {
  return { id: of.id, estado: of.estado, propiedad: of.propiedad, fecha: of.fecha, hora: of.hora, horaFin: of.horaFin, especialidad: of.especialidad || "",
    urgente: !!of.urgente, vendorId: of.vendorId || "", tomadaPor: of.tomadaPor || "", danos: (of.danos || []).map(function (d) { return { id: d.id }; }) };
}
/* Un trabajo ya tomado cuya salida desapareció (el huésped se quedó más días o canceló). Sin reservas no se sabe nada: []. */
function mantSinSalida_(ofertas, reservas, hoy) {
  var hay = {}; (reservas || []).forEach(function (r) { hay[String((r && r.checkOut) || "").slice(0, 10) + "|" + mantNorm_(r && r.propiedad)] = 1; });
  if (!(reservas || []).length) return [];
  return (ofertas || []).filter(function (of) {
    return of.estado === "tomada" && of.fecha > hoy && !of.avisoSinSalida && !hay[of.fecha + "|" + mantNorm_(of.propiedad)];
  });
}

/* El interruptor: EPI_MANT_AUTO = "1" y las llaves de los avisos. Una sola función; todo lo de aquí la pregunta. */
function mantEncendido_() {
  var ll = pushEpiLlaves_();
  return !!(ll.app && ll.key) && PropertiesService.getScriptProperties().getProperty("EPI_MANT_AUTO") === "1";
}

/* ── Hoja «Ofertas» (una fila por oferta, con su JSON) ─────────────────────────────────────────────────── */

/* Leer nunca crea la hoja: la crea el primer trabajo que se guarda. */
function mantHoja_(crear) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(MANT_OFERTAS_SHEET_);
  if (!sh && crear) { sh = ss.insertSheet(MANT_OFERTAS_SHEET_); sh.appendRow(["id", "estado", "fecha", "propiedad", "json"]); sh.setFrozenRows(1); }
  return sh;
}
function mantLeer_() {
  var sh = mantHoja_(false), v = sh ? sh.getDataRange().getValues() : [], out = [];
  for (var i = 1; i < v.length; i++) { try { var o = JSON.parse(String(v[i][4] || "")); if (o && o.id) out.push(o); } catch (e) { } }
  return out;
}
function mantGuardar_(lista) {
  var sh = mantHoja_(true), corte = mantSumarDias_(mantHoy_(), -60);
  var filas = (lista || []).filter(function (o) { return o && o.id && String(o.fecha || "") >= corte; })
    .map(function (o) { return hojaFila_([o.id, o.estado, o.fecha, o.propiedad, JSON.stringify(o)]); });
  var ultima = sh.getLastRow();
  if (filas.length) sh.getRange(2, 1, filas.length, 5).setValues(filas);   // primero lo nuevo encima; después se limpia lo que sobró
  if (ultima > filas.length + 1) sh.getRange(filas.length + 2, 1, ultima - filas.length - 1, 5).clearContent();
}
function mantConLock_(fn) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: "ocupado" }; }
  try { return fn(); } finally {
    try { SpreadsheetApp.flush(); } finally { try { lock.releaseLock(); } catch (e2) { } }   // lo escrito llega a la hoja antes de darle el turno a otro
  }
}
function mantHoy_() { return Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd"); }
function mantFechaLinda_(ymd) {
  var d = new Date(String(ymd) + "T12:00:00Z"), dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return dias[d.getUTCDay()] + " " + d.getUTCDate() + " " + meses[d.getUTCMonth()];
}
function mantAvisarOferta_(of, ids) {
  if (!ids || !ids.length) return null;
  if (!mantEncendido_()) return null;
  var lugar = [of.edificio, of.unidad].filter(Boolean).join(" ") || of.propiedad;
  return pushEpi_(ids, of.urgente ? "Trabajo urgente" : "Tienes un trabajo",
    lugar + " · " + mantFechaLinda_(of.fecha) + ", " + of.hora + " a " + of.horaFin + ". Tienes " + (of.urgente ? MANT_RELOJ_URGENTE_MIN_ : MANT_RELOJ_MIN_) + " min para tomarlo.",
    "https://epi.spacioam.com/?oferta=" + encodeURIComponent(of.id));
}
function mantAvisarNadie_(of, vendors) {
  var admins = (vendors || []).filter(function (v) { return v && v.isAdmin && v.active !== false; });
  var txt = "Nadie tomó el trabajo de " + of.propiedad + " del " + mantFechaLinda_(of.fecha) + ". En la corrida de las 6 pm se arma en la salida siguiente.";
  try { pushEpi_(admins.map(function (v) { return v.id; }), "Nadie tomó un trabajo", txt, "https://epi.spacioam.com/"); } catch (e) { }
  try { avisarAdmins_(vendors, [{ msg: txt }], mantHoy_()); } catch (e2) { }
}

/* Al tomarlo: el trabajo entra a la programación (tipo Mantenimiento, 11:00 a 15:00), los daños quedan con su
   mantenimiento programado y el técnico recibe el correo de siempre como respaldo. */
function mantTomarEfectos_(of, vendors) {
  var v = (vendors || []).filter(function (x) { return String(x.id) === String(of.tomadaPor); })[0];
  if (!v) return;
  var email = String(v.email || "").toLowerCase(), hoy = mantHoy_(), codigo = "";
  var falla = function (que, e) { console.error("mantTomarEfectos_ " + que + ": " + e); try { bitLog_("error", "Mantenimiento tomado (" + of.id + "): no pude guardar " + que + ". Revísalo en Programación.", "mantenimiento"); } catch (x) { } };
  /* El código de acceso no se guarda en la oferta: se busca en la propiedad al tomarla, como al programar a mano. */
  try { var cfgP = getConfig(); codigo = String((((cfgP && cfgP.props) || []).filter(function (x) { return x && x.name === of.propiedad; })[0] || {}).codigoAcceso || ""); } catch (eP) { }
  try {
    var g = mantConLock_(function () {
      var prev = schedRead_() || [];
      if (prev.some(function (s) { return s && s.id === "sc_" + of.id; })) return { ok: true };
      /* origen «manual»: lo decidió una persona, así que ni el motor ni las pantallas lo mueven ni lo dan de baja solos
         (si su salida desaparece, mantSalidas_ le avisa a quien administra). */
      var s = { id: "sc_" + of.id, key: of.fecha + "|" + mantNorm_(of.propiedad) + "|mant|" + of.id, fecha: of.fecha, hora: of.hora, horaFin: of.horaFin,
        propiedad: of.propiedad, zona: of.zona, edificio: of.edificio, unidad: of.unidad, habitaciones: 1, tipo: "Mantenimiento",
        entradaHoy: false, codigoAcceso: codigo, vendorId: String(v.id), vendorEmail: email, orden: 1,
        estado: "confirmada", origen: "manual", motivo: "reparación de daño reportado (oferta " + of.id + ")", generadoEn: hoy, notificadoEn: hoy };
      schedGuardar_(prev.concat([s]), "Mantenimiento tomado por el técnico", "Sistema · mantenimiento");
      return { ok: true };
    });
    if (!g || !g.ok) falla("la programación", (g && g.error) || "sin respuesta");
  } catch (e) { falla("la programación", e); }
  try { mantMarcarDanos_(of, v); } catch (e2) { falla("el daño", e2); }
  try {
    notify({ to: [v.notifEmail || v.email], type: "mantenimientoProgramado", data: {
      tecnico: v.nombre || v.name || "", propiedad: of.propiedad, fecha: of.fecha, dia: mantFechaLinda_(of.fecha),
      hora: of.hora + " a " + of.horaFin, total: String((of.danos || []).length || 1),
      dano: (of.danos || []).map(function (d, i) { return (i + 1) + ". " + d.desc; }).join("\n"), nota: "", url: "https://epi.spacioam.com/" } });
  } catch (e3) { }
}
/* Con el mismo candado que saveReport__base: la celda se lee y se escribe adentro (segEscribir_, seguimiento.js). */
function mantMarcarDanos_(of, v) {
  var g = mantConLock_(function () {
    var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Reportes"); if (!sh) return { ok: true };
    (of.danos || []).forEach(function (d) {
      var fila = epiFilaReporte_(sh, d.id); if (!fila) return;
      segEscribir_(sh, fila, function () {
        return { mantProgramado: segLimpio_("mantProgramado", { fecha: of.fecha, email: v.email, nombre: v.nombre || v.name || "", programadoEn: mantHoy_(), nota: "", oferta: of.id }) };
      });
    });
    return { ok: true };
  });
  cacheBump_();
  if (!g || !g.ok) throw new Error((g && g.error) || "sin respuesta");
}

/* ── Acciones y activadores ──────────────────────────────────────────────────────────────────────────── */

/* Arma las ofertas nuevas. guardar=false → solo enseña lo que armaría (acción «mantPlan»). */
function mantSalidas_(guardar) {
  /* «mantPlan» lee todo: su respuesta se guarda 5 min para que pedirla seguido no cueste. */
  if (!guardar) { var hit = CacheService.getScriptCache().get("mantPlan"); if (hit) { try { return JSON.parse(hit); } catch (e0) { } } }
  var cfg = getConfig(), hoy = mantHoy_(), ahora = Date.now();
  var vendors = Array.isArray(cfg.vendors) ? cfg.vendors : epiVendors_();
  var reservas = Array.isArray(cfg.reservas) ? cfg.reservas : [];
  var reps = (getAll({ days: MANT_DIAS_DANO_ + 15 }).reports || []);
  var hacer = function () {
    var ofertas = mantLeer_();
    /* Lo que nadie tomó se suelta: sus daños se vuelven a armar en una salida posterior. */
    ofertas.forEach(function (of) { if (of.estado === "nadie" && of.fecha <= mantSumarDias_(hoy, 1)) { of.estado = "cancelada"; of.motivo = "nadie"; } });
    var plan = mantPlanear_({ hoy: hoy, reps: reps, reservas: reservas, ofertas: ofertas, uuid: function () { return Utilities.getUuid(); } });
    var schedules = []; try { schedules = schedRead_(); } catch (e) { }
    var avisos = [], sueltas = mantSinSalida_(ofertas, reservas, hoy);
    plan.nuevas.forEach(function (of) {
      of.creadaEn = ahora;
      var r = mantOfrecer_(of, mantTecnicos_(vendors, of.especialidad), mantCargas_(of.fecha, ofertas, schedules), ahora);
      ofertas.push(r.oferta);
      if (r.avisar.length) avisos.push([r.oferta, r.avisar]);
    });
    if (guardar) {
      sueltas.forEach(function (of) { of.avisoSinSalida = ahora; });
      mantGuardar_(ofertas);
      if (sueltas.length) { try { avisarAdmins_(vendors, sueltas.map(function (of) { return { msg: "El mantenimiento de " + of.propiedad + " del " + mantFechaLinda_(of.fecha) + " ya no tiene salida ese día: muévelo o cancélalo en Programación." }; }), hoy); } catch (e4) { } }
      avisos.forEach(function (a) { try { mantAvisarOferta_(a[0], a[1]); } catch (e) { } });
      try { mantAsegurarActivador_(); } catch (e2) { }
      try { bitLog_("mant", "ofertas armadas: " + plan.nuevas.length + " · sin salida: " + plan.sinSalida.length, "cron 6pm"); } catch (e3) { }
    }
    return { ok: true, guardado: !!guardar, nuevas: plan.nuevas.map(function (o) {
      return { id: o.id, propiedad: o.propiedad, fecha: o.fecha, estado: o.estado, especialidad: o.especialidad, danos: o.danos.length, para: o.vendorId };
    }), sinSalida: plan.sinSalida, viejos: plan.viejos.length };
  };
  if (guardar) return mantConLock_(hacer);
  var res = hacer(); try { CacheService.getScriptCache().put("mantPlan", JSON.stringify(res).slice(0, 90000), 300); } catch (e5) { }
  return res;
}

/* La corrida de las 6 pm (cronProgramar18) llama aquí con lo que le dio su activador. Solo arma con el interruptor encendido y
   desde ese activador: una corrida a mano reparte limpiezas y nada más. */
function mantSalidasCron_(e) {
  if (!mantEncendido_()) return { ok: true, apagado: true };
  return e && e.triggerUid ? mantSalidas_(true) : { ok: true, aMano: true };
}

/* Cada 5 min: la oferta cuyo reloj llegó a cero pasa al siguiente técnico; si ya no hay, «Nadie tomó». */
function cronOfertas(e) {
  if (typeof epiSaltarActivador_ === "function" && epiSaltarActivador_(e)) return;
  if (!mantEncendido_()) return { ok: true, apagado: true };
  var ahora = Date.now(), vendors = epiVendors_(), schedules = [];
  try { schedules = schedRead_(); } catch (x) { }
  var avisos = [], nadie = [];
  var r = mantConLock_(function () {
    var ofertas = mantLeer_(), cambio = false;
    ofertas.forEach(function (of) {
      if (of.estado !== "oferta" || !of.venceEn || of.venceEn > ahora) return;
      cambio = true;
      mantAnota_(of, { t: ahora, que: "venció", quien: of.vendorId });
      if (of.urgente) of.urgente = false;   // el urgente que nadie tomó en 10 min sigue como normal, uno por uno
      var x = mantOfrecer_(of, mantTecnicos_(vendors, of.especialidad), mantCargas_(of.fecha, ofertas, schedules), ahora);
      if (x.avisar.length) avisos.push([x.oferta, x.avisar]);
      if (x.oferta.estado === "nadie") nadie.push(x.oferta);
    });
    if (cambio) mantGuardar_(ofertas);
    return { ok: true, vencidas: avisos.length + nadie.length };
  });
  avisos.forEach(function (a) { try { mantAvisarOferta_(a[0], a[1]); } catch (x) { } });
  nadie.forEach(function (of) { mantAvisarNadie_(of, vendors); });
  return r;
}
function mantAsegurarActivador_() {
  var hay = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "cronOfertas"; });
  if (!hay) ScriptApp.newTrigger("cronOfertas").timeBased().everyMinutes(5).create();
}

/* La única entrada de las acciones de avisos y ofertas (route la llama con la sesión ya comprobada). */
function mantAccion_(p, ses) {
  var pide = MANT_ACCIONES_[p.action], vendors = epiVendors_(), L = epiLector_(p, ses, vendors), no = function (e) { return { ok: false, error: e }; };
  if (!ses && L.nivel !== 4) return no("sesion");
  if (MANT_PERSONA_.indexOf(p.action) >= 0) {
    if (!ses) return no("sesion");
    L = epiLector_({}, ses, vendors);   // el papel de la persona, venga o no la llave del robot
  }
  if (pide !== "ficha") {
    if (!(L.nivel >= pide)) return no("permiso");
    if (p.action === "ofertasAdmin") return mantOfertasAdmin_(vendors, L.nivel === 4);
    if (p.action === "mantPlan") return mantSalidas_(false);
    if (p.action === "pushPrueba") return pushEpiPrueba_(vendors.filter(function (v) { return mantEsTecnico_(v) && String(v.id) === String(p.vendorId || ""); })[0]);
    return mantEncendido_() ? mantOfertaUrgente_(p.id, vendors) : no("apagado");
  }
  /* La ficha sale de la sesión: una sola y de mantenimiento. */
  var f = L.propias.length === 1 && mantEsTecnico_(L.propias[0]) ? L.propias[0] : null;
  if (!f) return no("permiso");
  if (p.action === "pushConfig") return Object.assign({ ok: true, encendido: mantEncendido_() }, pushEpiConfig_(f.id));
  if (p.action === "pushRegistrar") return pushEpiRegistrar_(f.id, p.estado);
  if (!mantEncendido_()) return no("apagado");
  return p.action === "ofertasMias" ? mantOfertasMias_(f) : mantOfertaResponder_(p.id, String(f.id), p.decision, p.fecha, vendors);
}

/* Las ofertas de un técnico (las que puede tomar ahora y las que ya tomó, de hoy en adelante). */
function mantOfertasMias_(v) {
  var vendorId = String(v.id), ahora = Date.now(), hoy = mantHoy_();
  var lista = mantLeer_().filter(function (of) {
    if (of.estado === "tomada") return of.tomadaPor === vendorId && of.fecha >= hoy;
    if (of.estado !== "oferta" || !(of.venceEn > ahora)) return false;
    if (of.vendorId === vendorId) return true;
    return of.vendorId === "*" && mantTecnicos_([v], of.especialidad).length > 0;
  }).map(function (of) { return mantVistaTecnico_(of, vendorId); });
  return { ok: true, ofertas: lista, ahora: ahora };
}

/* Las reservas que Epi tiene guardadas en este momento, de la celda y no de la copia de getConfig. null = no se pudieron leer. */
function mantReservasYa_() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Config");
  var f = (sh ? sh.getDataRange().getValues() : []).filter(function (x) { return x[0] === "reservas"; })[0];
  try { var l = JSON.parse(String((f && f[1]) || "")); return Array.isArray(l) && l.length ? l : null; } catch (e) { return null; }
}
/* ¿Todos los daños de la oferta siguen abiertos, leídos ahora de «Reportes»? */
function mantDanosAbiertos_(of) {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Reportes"), tz = Session.getScriptTimeZone();
  return !!sh && (of.danos || []).length > 0 && of.danos.every(function (d) {
    var fila = epiFilaReporte_(sh, d.id); if (!fila) return false;
    return mantDanoAbierto_(Object.assign(rowToReport_(sh.getRange(fila, 1, 1, COLS.length).getValues()[0], tz), segFilas_(sh, fila, 1)[0] || {}));
  });
}
/* Antes de tomarla o de ofrecerla a todos, con el candado puesto: los daños siguen abiertos y esa salida existe. Si no, la
   oferta se cancela (lo que quede abierto se vuelve a armar en la corrida de las 6 pm). Devuelve null si todo sigue igual. */
function mantYaNoEsta_(of, fecha, ofertas, ahora) {
  var abiertos = mantDanosAbiertos_(of), res = abiertos ? mantReservasYa_() : null;
  if (abiertos && !res) return { ok: false, error: "sin_reservas" };   // sin reservas no se sabe nada: ni se toma ni se cancela
  if (abiertos && res.some(function (r) { return String((r && r.checkOut) || "").slice(0, 10) === fecha && mantNorm_(r.propiedad) === mantNorm_(of.propiedad); })) return null;
  of.estado = "cancelada"; of.motivo = abiertos ? "sin salida" : "sin daño abierto"; of.vendorId = ""; of.venceEn = 0; of.urgente = false;
  mantAnota_(of, { t: ahora, que: "cancelada: " + of.motivo });
  mantGuardar_(ofertas);
  try { bitLog_("mant", "oferta " + of.id + ": cancelada, " + of.motivo, "sistema"); } catch (e) { }
  return { ok: false, error: "ya_no_esta" };
}

function mantOfertaResponder_(id, vendorId, decision, fecha, vendors) {
  var ahora = Date.now(), aviso = null, tomada = null;
  var r = mantConLock_(function () {
    var ofertas = mantLeer_(), of = ofertas.filter(function (x) { return x.id === String(id || ""); })[0];
    var ids = of ? mantTecnicos_(vendors, of.especialidad).map(function (v) { return String(v.id); }) : [];
    var copia = of ? JSON.parse(JSON.stringify(of)) : null, x = mantResponder_(copia, vendorId, decision, String(fecha || ""), ahora, ids);
    if (!x.ok) return x;
    if (x.igual) return { ok: true, oferta: mantVistaTecnico_(of, vendorId) };   // ya lo había dicho: no hay nada que guardar
    if (copia.estado === "tomada") { var falta = mantYaNoEsta_(of, copia.fecha, ofertas, ahora); if (falta) return falta; }
    Object.assign(of, copia);
    if (x.siguiente) {
      var schedules = []; try { schedules = schedRead_(); } catch (e) { }
      var y = mantOfrecer_(of, mantTecnicos_(vendors, of.especialidad), mantCargas_(of.fecha, ofertas, schedules), ahora);
      if (y.avisar.length) aviso = [of, y.avisar];
      if (of.estado === "nadie") aviso = ["nadie", of];
    }
    if (of.estado === "tomada") tomada = of;
    mantGuardar_(ofertas);
    try { bitLog_("mant", "oferta " + of.id + ": " + decision + (fecha ? " " + fecha : ""), String(vendorId)); } catch (e2) { }
    return { ok: true, oferta: mantVistaTecnico_(of, vendorId) };
  });
  if (tomada) mantTomarEfectos_(tomada, vendors);
  if (aviso && aviso[0] === "nadie") mantAvisarNadie_(aviso[1], vendors);
  else if (aviso) { try { mantAvisarOferta_(aviso[0], aviso[1]); } catch (e) { } }
  return r;
}

/* Urgente (T4): se ofrece a todos los que pueden a la vez, con reloj de 10 min; el primero que lo toma se lo queda. */
function mantOfertaUrgente_(id, vendors) {
  var ahora = Date.now(), aviso = null;
  var r = mantConLock_(function () {
    var ofertas = mantLeer_(), of = ofertas.filter(function (x) { return x.id === String(id || ""); })[0];
    if (!of || (of.estado !== "oferta" && of.estado !== "nadie")) return { ok: false, error: "ya_no_esta" };
    if (of.urgente && of.vendorId === "*") return { ok: false, error: "ya_es_urgente" };
    var falta = mantYaNoEsta_(of, of.fecha, ofertas, ahora); if (falta) return falta;
    /* Como mucho una vez por oferta cada 10 min: a cada técnico le suena el teléfono. */
    var c = CacheService.getScriptCache(), k = "urg_" + String(of.id).slice(0, 200);
    if (c.get(k)) return { ok: false, error: "espera" };
    c.put(k, "1", MANT_RELOJ_URGENTE_MIN_ * 60);
    of.urgente = true;
    var y = mantOfrecer_(of, mantTecnicos_(vendors, of.especialidad), {}, ahora);
    if (y.avisar.length) aviso = [of, y.avisar];
    mantGuardar_(ofertas);
    return { ok: true, estado: of.estado };
  });
  if (aviso) { try { mantAvisarOferta_(aviso[0], aviso[1]); } catch (e) { } }
  return r;
}

/* Para quien administra: los trabajos vivos, quiénes son de mantenimiento y (solo el principal) quién tiene los avisos activos. */
function mantOfertasAdmin_(vendors, principal) {
  var hoy = mantHoy_(), ll = pushEpiLlaves_();
  return { ok: true, encendido: mantEncendido_(), llaves: !!(ll.app && ll.key),
    ofertas: mantLeer_().filter(function (of) { return of.fecha >= mantSumarDias_(hoy, -1) && of.estado !== "cancelada"; }).map(mantVistaAdmin_),
    tecnicos: vendors.filter(mantEsTecnico_).map(function (v) { return String(v.id); }), avisos: principal ? pushEpiAvisosLeer_() : {} };
}
