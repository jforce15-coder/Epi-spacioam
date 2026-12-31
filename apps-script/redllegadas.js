/* ═══ RED DE LLEGADAS (Juan, 30-dic-2026: «revisemos para que no vuelva a pasar») ═════════════════════════════════
   Qué pasó: el 30-dic dos apartamentos recibieron huésped sin limpieza.
     · Caso A · un apartamento se limpió el día de su última salida (con su formulario) y pasó 8 días vacío. A las
       10:31 p. m. entró una reserva para llegar al día siguiente a las 3:00 p. m. y nadie lo repasó. En Epi una
       limpieza solo nace de una salida (SCHED.limpiezasRequeridas mira el checkOut): nada miraba las llegadas.
     · Caso B · un apartamento tenía salida y llegada el mismo día. Su limpieza estaba en la ruta de las 11:00 y no se
       hizo: a las 8:00 p. m. seguía sin formulario. El corte de la 1:00 pm (cronAlertaLimpiezas13) solo avisa cuando
       un técnico lleva CERO formularios; no miraba apartamento por apartamento.
   Es el espejo de la red de salidas (redsalidas.js): aquella cuida que toda salida tenga su limpieza; esta, que ningún
   huésped llegue a un apartamento sin limpiar sin que administración se entere antes. Dos reglas:
     R2 (encendida) · llegada de hoy con la limpieza sin hacer. A la 1:00 pm, dentro del mismo activador del corte
        (llegCorte13_): por cada llegada de hoy cuyo apartamento tiene una limpieza de hoy en la programación (ni
        cancelada ni mantenimiento) y ningún formulario de hoy, se avisa a los administradores apartamento por
        apartamento: cuál es, que el huésped entra a las 3:00 p. m., quién la tiene y qué hacer. También si hoy hay
        salida y llegada y ninguna limpieza en la programación. Cada apartamento se avisa una sola vez por día.
     R1 (apagada) · llegada a un apartamento que lleva días vacío. Si entre el último formulario de limpieza del
        apartamento y la llegada pasaron N días o más, se propone un «Repaso» el día de la llegada como TENTATIVA
        (origen «red»: nadie recibe ruta hasta que un administrador la confirme) y se avisa (llegRepasos_). N es la
        propiedad del script EPI_REPASO_DIAS; sin ella, o con 0, la regla no hace nada (Juan todavía no decide el
        número). Corre para las llegadas de hoy en cronRevisar06 (solo en la corrida del activador) y en cada
        cronSyncReservas (la reserva que entra el mismo día) y para las de mañana en cronProgramar18. Sin ningún formulario del apartamento en la hoja no
        propone nada: solo lo anota en la bitácora.
   Los avisos van solo a los administradores: el correo de siempre (notify), con el detalle, y el aviso de la app
   (pushEpi_), si tiene sus llaves, que solo dice cuántas llegadas son (sin nombres ni fechas). Un apartamento cuenta
   como avisado solo si algo salió. Nada le llega al huésped ni al equipo. Una falla de esta red nunca tumba el reparto: en Código.js cada
   llamada va en su try/catch.
   Check con dobles: .github/red-llegadas.js. */

var LLEG_HORA_ENTRADA_ = "3:00 p. m.";            // la hora a la que entra el huésped
var LLEG_REPASO_PROP_ = "EPI_REPASO_DIAS";        // R1: días vacío desde los que se propone el repaso (sin ella o 0 = apagada)
var LLEG_MARCAS_PROP_ = "EPI_LLEG_AVISADAS";      // qué apartamento ya se avisó cada día: { "<fecha>": { "<marca><apartamento>": 1 } }

/* Cuántos días vacío piden repaso. 0 = la regla está apagada. */
function llegRepasoDias_() {
  var n = parseInt(PropertiesService.getScriptProperties().getProperty(LLEG_REPASO_PROP_) || "", 10);
  return n > 0 ? n : 0;
}

/* Un repaso (el trabajo que propone R1). La cancelación de huérfanas no lo toca: no nace de una salida. */
function llegEsRepaso_(s) { return /^repaso/i.test(String((s && s.tipo) || "").trim()); }
/* ¿Esta fila de la programación es la limpieza del apartamento? Un mantenimiento o una visita no lo son. */
function llegEsLimpieza_(s) { var t = String((s && s.tipo) || "").trim(); return !t || /^(limpieza|repaso)/i.test(t); }

/* ── La lógica, pura: recibe reservas, programación, formularios y fecha, y devuelve qué falta. No lee ni escribe. ──
   o = { fecha, hoy, reservas, props, schedules,
         formularios: [{ propiedad }] de ese día (R2; sin ella, R2 no se mira),
         ultimos: { <apartamento>: "yyyy-MM-dd" } con el último formulario de limpieza (R1), repasoDias: N (R1) }
   Devuelve { fecha, llegadas,
     sinHacer:    [{ propiedad, clave, fila, salidaHoy }]  hay limpieza en la programación y ningún formulario
     sinLimpieza: [{ propiedad, clave }]                   salida y llegada el mismo día y ninguna limpieza
     repasos:     [{ propiedad, clave, ultimo, dias, habitaciones, reservaId }]  lleva N días o más sin limpieza
     sinHistorial:[{ propiedad, clave }]                   ningún formulario del apartamento: no se propone nada
     alDia:       [clave]                                  su última limpieza es reciente
     sinLlegada:  [id]                                     repasos tentativos de la red cuya llegada ya no existe } */
function llegRevisar_(o) {
  var fecha = String(o.fecha || "").slice(0, 10), hoy = String(o.hoy || fecha).slice(0, 10);
  var N = parseInt(o.repasoDias, 10) || 0;
  var reservas = (o.reservas || []).filter(function (r) {
    return r && String(r.propiedad || "").trim() && !/cancel|declin/i.test(String(r.estado || r.status || ""));
  });
  var props = {};
  (o.props || []).forEach(function (p) { var n = p && (p.name || p.nombre); if (n) props[nk_(n)] = p; });
  var forms = null;
  if (o.formularios) { forms = {}; o.formularios.forEach(function (f) { if (f) forms[nk_(f.propiedad)] = 1; }); }
  var filas = {};
  (o.schedules || []).forEach(function (s) {
    if (!s || String(s.fecha || "").slice(0, 10) !== fecha || !llegEsLimpieza_(s)) return;
    var k = nk_(s.propiedad);
    (filas[k] = filas[k] || []).push(s);
  });
  function dia(x) { return String(x || "").slice(0, 10); }
  var out = { fecha: fecha, llegadas: 0, sinHacer: [], sinLimpieza: [], repasos: [], sinHistorial: [], alDia: [], sinLlegada: [] };
  var llegan = {};
  reservas.forEach(function (r) {
    if (dia(r.checkIn) !== fecha) return;
    var k = nk_(r.propiedad);
    if (llegan[k]) return;
    llegan[k] = 1;
    /* Apartamento en pausa (fuera de servicio): no entra al reparto y tampoco a esta red. */
    if (SCHED.enPausa(props[k], fecha, "limpieza")) return;
    out.llegadas++;
    var otras = reservas.filter(function (x) { return x !== r && nk_(x.propiedad) === k; });
    var salidaHoy = otras.some(function (x) { return dia(x.checkOut) === fecha; });
    var todas = filas[k] || [];
    var vivas = todas.filter(function (s) { return !trabajoCancelado_(s); });

    /* R2 · la limpieza de hoy no tiene formulario. */
    if (forms && !forms[k]) {
      if (vivas.length) {
        var conPersona = vivas.filter(function (s) { return String(s.vendorEmail || s.vendorId || "").trim(); });
        out.sinHacer.push({ propiedad: r.propiedad, clave: k, fila: conPersona[0] || vivas[0], salidaHoy: salidaHoy });
      } else if (salidaHoy && !todas.some(function (s) { return s.canceladaPor !== "sistema"; })) {
        /* Si una persona canceló la limpieza de ese día, ya lo decidió (igual que en la red de salidas). */
        out.sinLimpieza.push({ propiedad: r.propiedad, clave: k });
      }
    }

    /* R1 · lleva días vacío. No aplica si hay una salida entre hoy y la llegada (esa limpieza es de la red de salidas,
       y su formulario puede estar por subir), ni si ese día ya hay una limpieza o una persona la canceló. */
    if (N > 0 && o.ultimos) {
      var conSalida = otras.some(function (x) { var co = dia(x.checkOut); return co >= hoy && co <= fecha; });
      var decidido = todas.some(function (s) { return !trabajoCancelado_(s) || s.canceladaPor !== "sistema"; });
      if (!conSalida && !decidido) {
        var u = dia(o.ultimos[k]);
        if (!u) out.sinHistorial.push({ propiedad: r.propiedad, clave: k });
        else {
          var d = SCHED.dias(u, fecha);
          if (d >= N) out.repasos.push({ propiedad: r.propiedad, clave: k, ultimo: u, dias: d, reservaId: r.id || "",
            habitaciones: parseInt(r.habitaciones || (props[k] && (props[k].cuartos || props[k].habitaciones)) || 1, 10) || 1 });
          else out.alDia.push(k);
        }
      }
    }
  });
  /* Un repaso tentativo de la red que nadie confirmó y cuya llegada desapareció (la reserva se canceló o se movió). */
  Object.keys(filas).forEach(function (k) {
    if (llegan[k]) return;
    filas[k].forEach(function (s) {
      if (llegEsRepaso_(s) && s.origen === "red" && String(s.estado || "") === "tentativa" && !s.notificadoEn) out.sinLlegada.push(s.id);
    });
  });
  return out;
}

/* ── Lo que rodea a la lógica: marcas para no repetir, nombres y avisos ── */

/* Las marcas de hoy en adelante (las de días pasados se sueltan). */
function llegMarcas_(hoy) {
  var m = {};
  try { m = JSON.parse(PropertiesService.getScriptProperties().getProperty(LLEG_MARCAS_PROP_) || "{}") || {}; } catch (e) { m = {}; }
  Object.keys(m).forEach(function (f) { if (f < hoy) delete m[f]; });
  return m;
}
/* Leer y volver a escribir las marcas va con el candado del script (como en redsalidas.js): dos corridas a la vez no se
   pisan. Sin candado no escribe y responde false. */
function llegMarcar_(hoy, fecha, claves) {
  if (!claves || !claves.length) return false;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) { console.error("red de llegadas, marcas: no hubo candado"); return false; }
  try {
    var m = llegMarcas_(hoy);
    m[fecha] = m[fecha] || {};
    claves.forEach(function (c) { m[fecha][c] = 1; });
    PropertiesService.getScriptProperties().setProperty(LLEG_MARCAS_PROP_, JSON.stringify(m));
    return true;
  } catch (e) { console.error("red de llegadas, marcas: " + e); return false; }
  finally { lock.releaseLock(); }
}

/* Cómo se llama quien tiene el trabajo (nunca su correo). "" si la fila no tiene persona. */
function llegPersona_(s, vendors) {
  if (!s || !String(s.vendorEmail || s.vendorId || "").trim()) return "";
  var v = fichaDe_(s, vendors);
  return (v && ([v.primerNombre, v.primerApellido].filter(Boolean).join(" ") || v.name)) || "una persona que no está en el equipo";
}

/* Correo a los administradores y, si los avisos de la app tienen sus llaves, aviso a su teléfono. Responde true solo si
   algo salió: al menos un correo (notify dice cuántos) o el aviso de la app. Si no salió nada lo anota en la bitácora y
   quien llama no marca el apartamento como avisado. */
function llegAvisar_(vendors, asunto, cuerpo, tituloPush, textoPush) {
  var admins = (vendors || []).filter(function (v) { return v && v.isAdmin && v.active; });
  var correos = admins.map(function (v) { return v.email; }).filter(Boolean);
  var ids = admins.map(function (v) { return v.id; }).filter(function (x) { return x != null && x !== ""; });
  var salio = false;
  if (correos.length) {
    try { var r = notify({ to: correos, subject: asunto, body: cuerpo }); salio = !!(r && r.sent > 0); } catch (e) { console.error("red de llegadas, correo: " + e); }
  }
  if (ids.length) {
    try {
      var p = typeof pushEpi_ === "function" ? pushEpi_(ids, tituloPush, textoPush, EMAIL_APP_URL + "/") : null;
      if (p && p.ok) salio = true;
    } catch (e2) { console.error("red de llegadas, aviso de la app: " + e2); }
  }
  if (!salio) {
    try { bitLog_("error", "Red de llegadas: el aviso «" + asunto + "» no salió ni por correo ni por la app" +
      (admins.length ? "" : " (no hay administradores activos)") + ". No queda marcado como avisado.", "red de llegadas"); } catch (e3) {}
  }
  return salio;
}

/* El texto del aviso de la app: solo cuántas son y dónde está el detalle. Sin nombres ni fechas. */
function llegTextoPush_(n, una, varias) {
  return (n === 1 ? "1 " + una : n + " " + varias) + ". El detalle está en tu correo y en Programación.";
}

/* ── R2 · llegada de hoy con la limpieza sin hacer (1:00 pm) ── */

/* Una línea por apartamento: cuál es, a qué hora entra el huésped, quién la tiene y qué hacer. */
function llegLineaCorte_(x, vendors) {
  var ini = "• " + x.propiedad + " — el huésped entra hoy a las " + LLEG_HORA_ENTRADA_;
  if (!x.fila) return ini + ", hoy salió otro huésped y no hay ninguna limpieza en la programación. Asígnala ahora en Programación.";
  var quien = llegPersona_(x.fila, vendors);
  if (!quien) return ini + " y su limpieza está en la programación sin persona. Asígnala ahora en Programación.";
  if (String(x.fila.estado || "") === "tentativa" && !x.fila.notificadoEn)
    return ini + " y su limpieza sigue como tentativa con " + quien + ": nadie recibió la ruta. Confírmala y envía la ruta ahora, o pásala a otra persona.";
  return ini + " y su limpieza todavía no tiene formulario. La tiene " + quien +
    ". Llámale ahora: si no va a llegar a tiempo, pásala a otra persona en Programación.";
}
function llegTextoCorte_(lista, vendors, hoy) {
  return "Es la 1:00 pm del " + hoy + ". " + (lista.length === 1 ? "Esta llegada de hoy todavía no tiene su limpieza hecha:" : "Estas llegadas de hoy todavía no tienen su limpieza hecha:") + "\n\n" +
    lista.map(function (x) { return llegLineaCorte_(x, vendors); }).join("\n") +
    "\n\nEntra a Programación (" + EMAIL_APP_URL + ") para resolverlo antes de que llegue el huésped.";
}

/* Lo llama cronAlertaLimpiezas13 con lo que ya leyó. Devuelve { ok, llegadas, faltan, avisadas }. */
function llegCorte13_(cfg, vendors, hoy) {
  var reservas = Array.isArray(cfg && cfg.reservas) ? cfg.reservas : [];
  if (!reservas.some(function (r) { return r && String(r.checkIn || "").slice(0, 10) === hoy; })) return { ok: true, llegadas: 0, faltan: 0, avisadas: 0 };
  var rv = llegRevisar_({
    fecha: hoy, hoy: hoy, reservas: reservas, props: Array.isArray(cfg.props) ? cfg.props : [],
    schedules: Array.isArray(cfg.schedules) ? cfg.schedules : [], formularios: formulariosDelDia_(hoy)
  });
  var faltan = rv.sinHacer.concat(rv.sinLimpieza);
  var ya = llegMarcas_(hoy)[hoy] || {};
  var nuevas = faltan.filter(function (x) { return !ya["c" + x.clave]; });
  try {
    bitLog_("programacion", "Red de llegadas (" + hoy + ", 1:00 pm) — " + rv.llegadas + " llegadas · " + faltan.length + " con la limpieza sin hacer" +
      (faltan.length ? ": " + faltan.map(function (x) { return x.propiedad + (x.fila ? " (" + (llegPersona_(x.fila, vendors) || "sin persona") + ")" : " (sin limpieza en la programación)"); }).join(" | ") : "."),
      "red de llegadas", { faltan: faltan.length, nuevas: nuevas.length });
  } catch (eB) {}
  if (!nuevas.length) return { ok: true, llegadas: rv.llegadas, faltan: faltan.length, avisadas: 0 };
  var uno = nuevas.length === 1;
  var enviado = llegAvisar_(vendors,
    uno ? "Llegada de hoy sin limpieza: " + nuevas[0].propiedad : "Llegadas de hoy sin limpieza (" + nuevas.length + ")",
    llegTextoCorte_(nuevas, vendors, hoy),
    "Llegadas de hoy sin limpieza",
    llegTextoPush_(nuevas.length, "llegada de hoy sigue con la limpieza sin hacer", "llegadas de hoy siguen con la limpieza sin hacer"));
  if (enviado) llegMarcar_(hoy, hoy, nuevas.map(function (x) { return "c" + x.clave; }));
  return { ok: true, llegadas: rv.llegadas, faltan: faltan.length, avisadas: enviado ? nuevas.length : 0 };
}

/* ── R1 · llegada a un apartamento que lleva días vacío (apagada sin EPI_REPASO_DIAS) ── */

/* El último formulario de limpieza de cada apartamento: { <apartamento>: "yyyy-MM-dd" }. Valen los mismos que en
   formulariosDelDia_ (tradicional, profunda y ajuste). null si la hoja no se pudo leer. */
function llegUltimosFormularios_() {
  try {
    var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Reportes");
    if (!sh) return null;
    var data = sh.getDataRange().getValues();
    var head = (data[0] || []).map(function (h) { return String(h).toLowerCase().trim(); });
    var iCat = head.indexOf("categoria"), iProp = head.indexOf("propiedad"), iFec = head.indexOf("fecha");
    if (iCat < 0 || iProp < 0 || iFec < 0) return null;
    var out = {};
    for (var i = 1; i < data.length; i++) {
      var cat = String(data[i][iCat] || "").toLowerCase();
      if (cat.indexOf("limpieza tradicional") < 0 && cat.indexOf("profunda") < 0 && cat.indexOf("ajuste") < 0) continue;
      var fv = data[i][iFec];
      var f = (fv instanceof Date) ? Utilities.formatDate(fv, "GMT-6", "yyyy-MM-dd") : String(fv).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) continue;
      var k = nk_(data[i][iProp]);
      if (k && (!out[k] || f > out[k])) out[k] = f;
    }
    return out;
  } catch (e) { return null; }
}

function llegTextoRepasos_(lista, fecha) {
  return (lista.length === 1 ? "Este apartamento recibe huésped el " : "Estos apartamentos reciben huésped el ") + fecha + " a las " + LLEG_HORA_ENTRADA_ +
    " y " + (lista.length === 1 ? "lleva" : "llevan") + " varios días sin limpieza:\n\n" +
    lista.map(function (x) {
      return "• " + x.propiedad + " — su última limpieza con formulario fue el " + x.ultimo + " (hace " + x.dias + " días). " +
        (x.propuesta ? "Dejé un repaso como tentativa con " + x.propuesta + ": confírmalo y envía la ruta."
                     : "No encontré quién lo repase (" + (x.razon || "sin persona") + "): asígnalo a mano.");
    }).join("\n") +
    "\n\nNadie recibe la ruta hasta que lo confirmes. Entra a Programación (" + EMAIL_APP_URL + ").";
}

/* La red de las llegadas de un día: dia 0 = hoy, 1 = mañana. Solo con una copia fresca de las reservas (la que
   acaba de dejar la sincronización): con una copia vieja no propone nada.
   Devuelve { ok, fecha, apagada | sinLectura | repasos, tentativas, bajas, avisadas }. */
function llegRepasos_(dia) {
  var N = llegRepasoDias_();
  if (!N) return { ok: true, apagada: true };
  var hoy = Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd");
  var fecha = SCHED.shift(hoy, dia ? 1 : 0);
  var cfg = getConfig();
  var edad = redEdadH_(cfg.reservasSync);
  var reservas = Array.isArray(cfg.reservas) ? cfg.reservas : [];
  if (edad == null || edad >= RED_FRESCA_H_ || !reservas.length) return { ok: true, fecha: fecha, sinLectura: true };
  var vendors = epiListaDe_(cfg), props = Array.isArray(cfg.props) ? cfg.props : [];
  var schedules = Array.isArray(cfg.schedules) ? cfg.schedules : [];
  var ya = llegMarcas_(hoy)[fecha] || {};
  function revisar(ultimos) { return llegRevisar_({ fecha: fecha, hoy: hoy, reservas: reservas, props: props, schedules: schedules, ultimos: ultimos, repasoDias: N }); }

  /* Primero sin abrir la hoja: con «ultimos» vacío, todo lo que habría que mirar sale en sinHistorial. Lo que ya se
     miró hoy y no pedía nada («n») no se vuelve a mirar. */
  var rv = revisar({});
  var porMirar = rv.sinHistorial.filter(function (x) { return !ya["n" + x.clave]; });
  if (!porMirar.length && !rv.sinLlegada.length) return { ok: true, fecha: fecha, repasos: 0, tentativas: 0, bajas: 0, avisadas: 0 };
  var ultimos = {};
  if (porMirar.length) {
    ultimos = llegUltimosFormularios_();
    if (!ultimos) {
      try { bitLog_("error", "Red de llegadas (" + fecha + "): no pude leer los formularios: no sé cuándo se limpió cada apartamento.", "red de llegadas"); } catch (e) {}
      return { ok: true, fecha: fecha, sinFormularios: true };
    }
  }

  var nuevas = [], razones = {}, bajas = 0;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: true, fecha: fecha, ocupado: true };
  try {
    var cfg2 = getConfig();
    schedules = Array.isArray(cfg2.schedules) ? cfg2.schedules : schedules;
    rv = revisar(ultimos);
    var cambio = false;
    /* La llegada desapareció: el repaso tentativo que nadie confirmó se da de baja, firmado por el sistema. */
    if (rv.sinLlegada.length) {
      var caen = {};
      rv.sinLlegada.forEach(function (id) { caen[id] = 1; });
      schedules = schedules.map(function (s) {
        if (!s || !caen[s.id] || String(s.fecha || "").slice(0, 10) !== fecha || !llegEsRepaso_(s)) return s;
        bajas++;
        return Object.assign({}, s, { estado: "cancelada", estadoPrev: s.estado || "tentativa", canceladaEn: hoy, canceladaPor: "sistema",
          motivoCancel: "La llegada ya no existe en Hospitable" });
      });
      cambio = bajas > 0;
    }
    var pedir = porMirar.length ? rv.repasos : [];
    if (pedir.length) {
      var r = SCHED.planearDia({
        fecha: fecha, hoy: hoy, vendors: vendors, ratings: ratingsGuardados_(), pesoRating: 0.7,
        ausencias: Array.isArray(cfg2.ausencias) ? cfg2.ausencias : [], existentes: schedules,
        fijos: schedules.filter(function (s) { return s && String(s.fecha || "").slice(0, 10) === fecha && !trabajoCancelado_(s) && String(s.vendorEmail || "").trim(); }),
        limpiezas: pedir.map(function (x) {
          var p = SCHED.partes(x.propiedad), ficha = props.filter(function (q) { return q && nk_(q.name || q.nombre) === x.clave; })[0] || {};
          return { key: fecha + "|" + x.clave + "|repaso", fecha: fecha, propiedad: x.propiedad, zona: p.zona, edificio: p.edificio, unidad: p.unidad,
            habitaciones: x.habitaciones, tipo: "Repaso", entradaHoy: true, codigoAcceso: ficha.codigoAcceso || "", reservaId: x.reservaId };
        })
      });
      var marca = Date.now().toString(36);
      nuevas = (r.asignaciones || []).map(function (x, i) {
        return Object.assign({}, x, { id: "sc_lleg_" + fecha.replace(/-/g, "") + "_" + marca + "_" + i, estado: "tentativa", origen: "red", generadoEn: hoy,
          motivo: "red de llegadas: lleva días vacío antes de la llegada" + (x.motivo ? " · " + x.motivo : "") });
      });
      (r.sinAsignar || []).forEach(function (x) { if (x && x.lim) razones[nk_(x.lim.propiedad)] = x.razon || ""; });
      if (nuevas.length) { schedules = schedules.concat(nuevas); cambio = true; }
    }
    if (cambio) schedGuardar_(schedules, "Red de llegadas — " + (nuevas.length ? nuevas.length + " repaso(s) tentativo(s)" : "") +
      (nuevas.length && bajas ? " y " : "") + (bajas ? bajas + " repaso(s) dado(s) de baja" : "") + " del " + fecha, "Sistema · red de llegadas");
  } finally { lock.releaseLock(); }

  /* Lo que se miró y no pide nada no se vuelve a mirar hoy; lo que no tiene ni un formulario queda en la bitácora. */
  var sinHist = porMirar.length ? rv.sinHistorial : [];
  llegMarcar_(hoy, fecha, (porMirar.length ? rv.alDia : []).concat(sinHist.map(function (x) { return x.clave; })).map(function (k) { return "n" + k; }));
  var lista = (porMirar.length ? rv.repasos : []).map(function (x) {
    var t = nuevas.filter(function (s) { return nk_(s.propiedad) === x.clave; })[0];
    return { propiedad: x.propiedad, clave: x.clave, ultimo: x.ultimo, dias: x.dias, propuesta: t ? llegPersona_(t, vendors) : "", razon: t ? "" : (razones[x.clave] || "sin persona") };
  });
  try {
    bitLog_("programacion", "Red de llegadas (" + fecha + ") — " + rv.llegadas + " llegadas · " + lista.length + " a un apartamento con " + N + " días o más sin limpieza" +
      (lista.length ? ": " + lista.map(function (x) { return x.propiedad + " (" + x.dias + " días; " + (x.propuesta ? "tentativa: " + x.propuesta : x.razon) + ")"; }).join(" | ") : "") +
      (sinHist.length ? " · sin ningún formulario en la hoja, no propuse nada: " + sinHist.map(function (x) { return x.propiedad; }).join(", ") : "") +
      (bajas ? " · " + bajas + " repaso(s) dado(s) de baja porque la llegada ya no existe" : "") + ".",
      "red de llegadas", { repasos: lista.length, tentativas: nuevas.length, bajas: bajas });
  } catch (eB) {}
  var porAvisar = lista.filter(function (x) { return !ya["r" + x.clave]; }), avisadas = 0;
  if (porAvisar.length) {
    var uno = porAvisar.length === 1;
    var enviado = llegAvisar_(vendors,
      uno ? "Llegada del " + fecha + ": repaso por confirmar en " + porAvisar[0].propiedad : "Llegadas del " + fecha + ": repasos por confirmar (" + porAvisar.length + ")",
      llegTextoRepasos_(porAvisar, fecha),
      "Repasos por confirmar",
      llegTextoPush_(porAvisar.length, "llegada de " + (dia ? "mañana" : "hoy") + " es a un apartamento que lleva días sin limpieza",
        "llegadas de " + (dia ? "mañana" : "hoy") + " son a apartamentos que llevan días sin limpieza"));
    if (enviado) { avisadas = porAvisar.length; llegMarcar_(hoy, fecha, porAvisar.map(function (x) { return "r" + x.clave; })); }
  }
  return { ok: true, fecha: fecha, repasos: lista.length, tentativas: nuevas.length, bajas: bajas, avisadas: avisadas };
}
