/* ═══ LO QUE LLEGA DEL TELÉFONO ══════════════════════════════════════════════════════════════
   · Cuenta diaria de envíos: cuántos reportes, archivos y notas de bitácora llegan con sesión y sin ella. Solo números por
     día (propiedad EPI_ENVIOS, 45 días): nada de quién, qué ni de dónde. Se pide con la acción «cuentaEnvios» (el robot del
     Hub o el administrador principal).
   Revisión: .github/reportes-equipo.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_ENVIOS_ = { reporte: 1, archivo: 1, nota: 1 };
function epiContarEnvio_(que, p, ses) {
  try {
    if (!EPI_ENVIOS_[que]) return;
    var con = ses ? "con" : esRobot_(p) ? "robot" : "sin", dia = Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd");
    var lock = LockService.getUserLock(), mio = !lock.hasLock() && lock.tryLock(3000);
    try {
      var pr = PropertiesService.getScriptProperties(), m = {}; try { m = JSON.parse(pr.getProperty("EPI_ENVIOS") || "{}") || {}; } catch (e) {}
      var d = m[dia] = m[dia] || {}, k = que + "_" + con; d[k] = (Number(d[k]) || 0) + 1;
      Object.keys(m).sort().slice(0, -45).forEach(function (x) { delete m[x]; });
      pr.setProperty("EPI_ENVIOS", JSON.stringify(m));
    } finally { if (mio) lock.releaseLock(); }
  } catch (e) { console.warn("epiContarEnvio_: " + e); }   // contar nunca frena un envío
}
function epiCuentaEnvios_(p, ses) {
  if (!esRobot_(p) && !(ses && epiEsPrincipal_(ses, epiVendors_()))) throw new Error("La cuenta la ve el administrador principal.");
  var m = {}; try { m = JSON.parse(PropertiesService.getScriptProperties().getProperty("EPI_ENVIOS") || "{}") || {}; } catch (e) {}
  return { dias: m };
}

/* ─── Guardar un reporte ───
   Un administrador y el robot guardan como siempre. Quien reporta:
   · uno nuevo entra sin pagar y con el monto que sale de la tarifa (limpiezas y supervisión) o el que pidió (lo demás). Si lo
     que pidió no es la tarifa, queda aparte en la columna 29 («pedido») hasta que un administrador lo confirme: cambia el
     monto o toca «Está bien» (montoVisto). Marcarlo pagado no lo confirma, ni desde una página anterior.
   · uno que ya está solo se completa: entran las fotos y los datos que faltaban. Pago y lo ya escrito no cambian; el monto
     lo cambia la persona del reporte mientras no esté pagado ni confirmado, y queda por confirmar igual que uno nuevo;
     la calidad la pone quien supervisa y la respuesta a una corrección, la persona del reporte.
   · uno nuevo que llega sin sesión entra igual, y queda marcado así hasta que un administrador lo confirme.
   · nadie guarda uno «Borrado»: para eso está deleteReport.
   Nada se rechaza por eso: el reporte siempre queda, y la respuesta dice con qué monto (quedo).
   Su seguimiento (estado del daño, urgencia, notas…) va aparte, en su propia columna, y cada papel cambia lo suyo:
   seguimiento.js. Si el seguimiento no quedó, la respuesta lo dice y el reporte se queda.
   Todo va en un solo turno del candado del script: el reporte, lo pedido y el seguimiento. */
var EPI_PEDIDO_COL_ = 29, EPI_QA_ = ["qaStatus", "qaComentario", "qaFecha", "qaRespuesta", "qaRespuestaFecha"], EPI_CON_FOTOS_ = ["fotoAntes", "fotoDespues", "factura", "danios", "inventario"];
function epiGuardarReporte_(p, ses) {
  var r = p.data; if (typeof r === "string") r = JSON.parse(r);
  if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("No llegó el reporte.");
  r = Object.assign({}, r); var limpio = epiIdReporte_(r.id);
  var equipo = epiVendors_(), L = epiLector_(p, ses, equipo), lock = LockService.getScriptLock(), mio = false, tengo = false, pone = null, quita = false, sigue = null, o;
  /* El seguimiento: solo si llega alguna de sus llaves. Uno resuelto no lo regresa una pantalla que no lo veía así (segRegresa_). */
  var regresa = false, seg = SEG_LLAVES_.some(function (k) { return r[k] !== undefined; }) ? function (antes, v) { regresa = !!r._segDe && L.nivel >= 2 && segRegresa_(antes, r); return segCambios_(antes, r, v, L); } : null;
  if (epiBorrado_(r.categoria)) return { saved: false, motivo: "Un reporte no se borra al guardarlo. Usa «Eliminar»." };
  try { tengo = lock.hasLock(); mio = !tengo && lock.tryLock(20000); } catch (e) {}   // si no hay turno se guarda igual: peor es perderlo
  try {
    var sh = epiHojaReportes_(); if (String(r.id) !== String(limpio) && !(r.id && epiFilaReporte_(sh, r.id))) r.id = limpio;   // uno guardado de antes conserva su número
    var f = epiFilaReporte_(sh, r.id), v = f && rowToReport_(sh.getRange(f, 1, 1, COLS.length).getValues()[0], Session.getScriptTimeZone());
    if (v && !epiBorrado_(v.categoria) && L.nivel < 3 && epiEsOtro_(v, r)) {   // dos teléfonos con el mismo número: son dos reportes
      r.id = String(r.id).slice(0, 39) + "b"; f = epiFilaReporte_(sh, r.id); v = f && rowToReport_(sh.getRange(f, 1, 1, COLS.length).getValues()[0], Session.getScriptTimeZone());
    }
    if (epiBorrado_(v ? v.categoria : "")) return { saved: false, borrado: true, motivo: "Ese reporte ya se había borrado." };   // un envío atrasado no lo revive
    if (L.nivel >= 3) {
      o = v && (r._light || r._uploading) ? epiSinPerderFotos_(v, r) : r;
      var ya = v && epiPedidoDe_(sh, f), paga = !!v && epiSi_(r.paid) && !epiSi_(v.paid), otro = !!v && nq_(r.total) !== nq_(v.total);
      quita = !!v && (r.montoVisto === true || (otro && !paga));
      if (ya && !ya.visto && !quita) { sigue = ya; if (otro) o = Object.assign({}, o, { total: v.total }); }   // pagar no pone ni confirma un monto pendiente
    } else if (v) { var c = epiSoloCompleta_(v, r, L, equipo, sh, f); o = c.rep; pone = c.pedido; }
    else {
      var n = epiReporteNuevo_(r, equipo); o = n.rep; pone = n.pedido;
      /* Uno nuevo queda por confirmar cuando no llega con la cuenta de esa persona: sin sesión, con una sesión sin papel
         en Epi, o a nombre de una ficha que no es de quien lo manda. Lo confirma un administrador. */
      if (!ses) pone = Object.assign({ pidio: 0, tarifa: 0 }, pone, { sin: true });
      else if (!L.nivel || !epiEsSuyo_(L, r.reportadoPor)) pone = Object.assign({ pidio: 0, tarifa: 0 }, pone, { otra: true });
    }
    var res = saveReport(o, seg, tengo || mio);   // con el turno ya tomado, saveReport__base no lo pide otra vez
    if (pone || quita) epiPedido_(sh, r.id, quita ? { visto: true } : Object.assign(pone, { por: (ses && ses.email) || "sin sesión", en: new Date().toISOString() }));
    if (res && res.action === "created") epiContarEnvio_("reporte", p, ses);
    var igual = res && res.action === "created" && ses && epiIgualA_(sh, o);
    res.quedo = { id: o.id, total: o.total == null ? "" : o.total, paid: epiSi_(o.paid), confirmado: quita };
    if (pone || sigue) { var m = pone || sigue; res.quedo.montoPedido = { pidio: nq_(m.pidio), tarifa: nq_(m.tarifa), sinSesion: !!m.sin }; if (m.otra) res.quedo.montoPedido.otraCuenta = true; }
    if (igual) { res.quedo.igual = true; bitLog_("reportes", "El reporte " + o.id + " es igual a otro: misma persona, propiedad, fecha y categoría (" + igual + ").", epiCorreo_(ses.email)); }
    if (res.seguimiento === "ocupado" && (L.nivel >= 3 || res.action === "updated")) throw new Error("El reporte quedó guardado, pero su seguimiento no. Se intenta otra vez.");
    if (res.seguimiento && res.seguimiento !== "ocupado") res.aviso = "El reporte quedó guardado. Su seguimiento (estado y notas) no: " + res.seguimiento;
    else if (regresa) res.aviso = "El reporte quedó guardado. Otra persona ya había marcado este daño como resuelto, así que sigue resuelto. Recarga para verlo.";
    delete res.seguimiento; return res;
  } finally { if (mio) { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } } }   // lo escrito llega a la hoja antes de darle el turno a otro
}
/* El número de un reporte: letras, números y guiones, hasta 40. Uno distinto se cambia siempre por el mismo, para que repetir el
   envío no lo duplique ni lo pierda. */
function epiIdReporte_(id) {
  if (id == null || id === "" || typeof id === "object") return Date.now();
  if (/^[A-Za-z0-9-]{1,40}$/.test(String(id))) return id;
  return "r-" + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(id), Utilities.Charset.UTF_8).slice(0, 12).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}
/* ¿Ya hay otro de la misma persona, propiedad, fecha y categoría? Devuelve su número. Se guarda igual: solo avisa. */
function epiIgualA_(sh, o) {
  var n = sh.getLastRow() - 1, tz = Session.getScriptTimeZone(), dia = function (x) { return x instanceof Date ? Utilities.formatDate(x, tz, "yyyy-MM-dd") : String(x || "").slice(0, 10); };
  var f = sh.getRange(2, 1, n, 6).getValues().filter(function (x) {
    return String(x[0]) !== String(o.id) && String(x[2]) === String(o.propiedad || "") && dia(x[3]) === dia(o.fecha) && String(x[4]) === String(o.categoria || "") && !!epiCorreo_(x[5]) && epiCorreo_(x[5]) === epiCorreo_(o.reportadoPor);
  })[0];
  return f ? String(f[0]) : "";
}
function epiSi_(x) { return x === true || /^(true|verdadero|1|s[ií])$/i.test(String(x)); }
function epiHojaReportes_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName("Reportes") || ss.insertSheet("Reportes");
  if (sh.getLastRow() === 0) sh.appendRow(COLS);
  return sh;
}
/* epiFilaReporte_ (la fila de un reporte, por su número) y epiEsSuyo_ (¿ese correo es de quien pide?): seguimiento.js. */
/* ¿Mismo número y otro trabajo? Solo si nada coincide: un administrador pudo corregir la persona o la propiedad. */
function epiEsOtro_(v, r) {
  return ["categoria", "propiedad", "reportadoPor"].every(function (k) { return String(r[k] || "") && String(v[k] || "").toLowerCase() !== String(r[k]).toLowerCase(); });
}
/* La tarifa de ese trabajo (limpiezas y supervisión): en una limpieza manda la de la propiedad; si no, la de la persona. 0 si no hay. */
function epiTarifaDe_(r, equipo, props) {
  if (!EPI_CON_TARIFA_.test(String(r.categoria || ""))) return 0;
  var t = 0, correo = epiCorreo_(r.reportadoPor);
  if (/^limpieza/i.test(r.categoria)) (props || []).forEach(function (c) { if (c && String(c.name || "") === String(r.propiedad || "") && nq_(c.tarifaEspecial) > 0) t = nq_(c.tarifaEspecial); });
  if (!t && correo) equipo.forEach(function (v) { if (!t && [v.email, v.notifEmail].concat(v.prevEmails || []).some(function (e) { return e && epiCorreo_(e) === correo; })) t = nq_(v.tarifaLimpieza); });
  return t;
}
var EPI_CON_TARIFA_ = /^(limpieza|supervisi)/i;
function epiReporteNuevo_(r, equipo) {
  var o = Object.assign({}, r), cat = String(r.categoria || ""), pidio = Math.max(0, nq_(r.total)), tarifa = epiTarifaDe_(r, equipo, getConfig({ slim: true }).props), pedido = null;
  o.paid = false; if (!/^(Spacio AM|Dueño)$/.test(String(o.pagadoPor || ""))) o.pagadoPor = "";
  EPI_QA_.forEach(function (k) { o[k] = k === "qaStatus" && r[k] === "pendiente" ? "pendiente" : ""; });
  var creado = Number(o.createdAt) || 0; if (!creado || creado > Date.now() + 36e5) o.createdAt = Date.now();
  if (/da[ñn]os/i.test(cat)) o.total = "";
  else {
    o.total = (EPI_CON_TARIFA_.test(cat) && tarifa ? tarifa : pidio) || "";
    if (pidio && pidio !== tarifa) pedido = { pidio: pidio, tarifa: tarifa };
  }
  return { rep: o, pedido: pedido };
}
/* El que ya estaba, con lo que le faltaba. */
function epiSoloCompleta_(v, r, L, equipo, sh, fila) {
  var pedido = null, o = epiSinPerderFotos_(v, Object.assign({}, r)), suyo = epiEsSuyo_(L, v.reportadoPor);
  /* Daños, inventario y factura los cambia la persona del reporte (o un administrador, que no pasa por aquí). Los demás solo
     los llenan si estaban vacíos o les suman enlaces de fotos. */
  if (!suyo) EPI_DE_SU_PERSONA_.forEach(function (k) { if (!epiVacia_(v[k]) && !epiSoloSuma_(v[k], sinFotoCompleta_(o[k]))) o[k] = v[k]; });
  COLS.forEach(function (k) {
    if (k === "fotosLimpieza" || EPI_CON_FOTOS_.indexOf(k) >= 0) return;
    o[k] = /^(descripcion|comentarios|hayDanios|nombreProducto|establecimiento|pais|ciudad)$/.test(k) && epiVacia_(v[k]) ? r[k] : v[k];
  });
  if (L.nivel === 2 && !suyo) EPI_QA_.forEach(function (k) { if (r[k] !== undefined) o[k] = r[k]; });
  else if (suyo && v.qaStatus === "correccion" && /^(corregido|futuro)$/.test(String(r.qaRespuesta || ""))) { o.qaStatus = o.qaRespuesta = r.qaRespuesta; o.qaRespuestaFecha = String(r.qaRespuestaFecha || "").slice(0, 10); }
  var pidio = Math.max(0, nq_(r.total)), ya = epiPedidoDe_(sh, fila) || {};
  if (suyo && !epiSi_(v.paid) && !ya.visto && pidio && pidio !== nq_(v.total) && pidio !== nq_(ya.pidio) && !/da[ñn]os/i.test(v.categoria)) {
    var tarifa = epiTarifaDe_(v, equipo, getConfig({ slim: true }).props);
    if (!EPI_CON_TARIFA_.test(v.categoria) || !tarifa) o.total = pidio;
    pedido = { pidio: pidio, tarifa: tarifa }; if (ya.sin) pedido.sin = true; if (ya.otra) pedido.otra = true;
  }
  return { rep: o, pedido: pedido };
}
var EPI_DE_SU_PERSONA_ = ["danios", "inventario", "factura"];
/* ¿nuevo es lo que ya estaba (viejo), solo con más enlaces de fotos? */
function epiSoloSuma_(viejo, nuevo) {
  var enlace = function (x) { return typeof x === "string" && /^https?:/.test(x); };
  if (epiVacia_(viejo)) return epiVacia_(nuevo) || enlace(nuevo) || (Array.isArray(nuevo) && nuevo.every(function (x) { return epiVacia_(x) || enlace(x); }));
  if (Array.isArray(viejo)) {
    if (!Array.isArray(nuevo)) return false;
    if (viejo.every(enlace)) return nuevo.every(enlace) && viejo.every(function (u) { return nuevo.indexOf(u) >= 0; });
    return nuevo.length >= viejo.length && nuevo.every(function (x, i) { return i < viejo.length ? epiSoloSuma_(viejo[i], x) : enlace(x); });
  }
  if (viejo && typeof viejo === "object") return !!nuevo && typeof nuevo === "object" && !Array.isArray(nuevo) && Object.keys(Object.assign({}, viejo, nuevo)).every(function (k) { return epiSoloSuma_(viejo[k], nuevo[k]); });
  return String(viejo) === String(nuevo == null ? "" : nuevo);
}
function epiVacia_(x) {
  if (x == null || x === "" || x === false) return true;
  return typeof x === "object" && Object.keys(x).every(function (k) { return epiVacia_(x[k]); });
}
/* Los enlaces de fotos que tiene un campo. */
function epiEnlaces_(x) {
  if (typeof x === "string") return /^https?:/.test(x) ? [x] : [];
  return x && typeof x === "object" ? Object.keys(x).reduce(function (a, k) { return a.concat(epiEnlaces_(x[k])); }, []) : [];
}
/* Un campo con fotos solo se cambia por uno que trae las que ya estaban: así un envío a medias, resumido o atrasado no borra. */
function epiSinPerderFotos_(v, r) {
  var o = Object.assign({}, r);
  camposDeFoto_(v).concat(EPI_CON_FOTOS_).forEach(function (k) {
    if (epiVacia_(v[k])) return;
    var nuevo = sinFotoCompleta_(r[k]), hay = epiEnlaces_(nuevo);
    if (epiVacia_(nuevo) || epiEnlaces_(v[k]).some(function (u) { return hay.indexOf(u) < 0; })) o[k] = v[k];
  });
  return o;
}
/* La columna «pedido»: qué se pidió y cuál era la tarifa (sin: llegó sin sesión; otra: lo mandó otra cuenta), o { visto } cuando un administrador ya lo
   confirmó: desde ahí el monto solo lo cambia un administrador. */
function epiPedidoDe_(sh, f) {
  if (sh.getMaxColumns() < EPI_PEDIDO_COL_) return null;
  try { return JSON.parse(sh.getRange(f, EPI_PEDIDO_COL_).getValue() || "null"); } catch (e) { return null; }
}
function epiPedido_(sh, id, x) {
  var f = epiFilaReporte_(sh, id), C = EPI_PEDIDO_COL_; if (!f) return;
  if (sh.getMaxColumns() < C) sh.insertColumnsAfter(sh.getMaxColumns(), C - sh.getMaxColumns());
  if (!String(sh.getRange(1, C).getValue() || "")) sh.getRange(1, C).setValue("pedido");
  sh.getRange(f, C).setValue(JSON.stringify(x)); cacheBump_();
}
/* Lo pedido de n filas desde una, sin quién lo pidió: { pidio, tarifa, sinSesion, otraCuenta } o null. */
function epiPedidos_(sh, desde, n) {
  if (n < 1 || sh.getMaxColumns() < EPI_PEDIDO_COL_) return [];
  return sh.getRange(desde, EPI_PEDIDO_COL_, n, 1).getValues().map(function (f) {
    try { var x = f[0] ? JSON.parse(f[0]) : null; if (!x || x.visto) return null; var r = { pidio: nq_(x.pidio), tarifa: nq_(x.tarifa) }; if (x.sin) r.sinSesion = true; if (x.otra) r.otraCuenta = true; return r; } catch (e) { return null; }
  });
}

/* ─── Archivos y notas de bitácora ─── */
var EPI_TIPOS_ = /^(image\/(jpe?g|png|webp|gif|hei[cf])|application\/pdf|video\/(mp4|quicktime|webm|3gpp|x-m4v))$/, EPI_CARPETAS_ = /^(limpieza|mantenimiento|ajuste|nuevo|producto|reporte|supervisi[oó]n|cancelaci[oó]n|trabajo|comprobantes|adelantos)$/i;
function epiArchivo_(p, ses) {
  var b = String(p.b64 || ""), mime = String(p.mime || (/^data:([^;,]+)/.exec(b) || [])[1] || "image/jpeg").toLowerCase().split(";")[0].trim();
  if (!b) throw new Error("No llegó el archivo.");
  if (!EPI_TIPOS_.test(mime)) throw new Error("Ese tipo de archivo no se puede subir. Usa una foto, un video o un PDF.");
  if (b.length > 28e6) throw new Error("El archivo pesa más de 20 MB. Usa uno más liviano.");
  var nombre = String(p.name || "archivo").replace(/[\u0000-\u001f\\\/:*?"<>|]+/g, "-").slice(-140), sub = String(p.subfolder || "").trim();
  if (!esRobot_(p) && epiTope_("archivo", ses, ses ? EPI_ARCHIVOS_HORA_ : EPI_ARCHIVOS_HORA_ * 3)) throw new Error("Ya subieron muchos archivos en esta hora. Lo que falta se envía solo más tarde.");
  var r = uploadFile(b, nombre, mime, EPI_CARPETAS_.test(sub) ? sub : "");
  epiContarEnvio_("archivo", p, ses); return r;
}
/* La bitácora dice con qué sesión llegó cada nota. Tope por persona y hora: una pantalla que falla en bucle no la llena. */
var EPI_NOTAS_HORA_ = 120, EPI_ARCHIVOS_HORA_ = 1000;   // un día de limpiezas con todas sus fotos cabe varias veces
function epiTope_(que, ses, tope) {
  var c = CacheService.getScriptCache(), k = que + "_" + (ses ? epiCorreo_(ses.email) : "sin").slice(0, 100) + "_" + Utilities.formatDate(new Date(), "GMT-6", "yyyyMMddHH"), n = Number(c.get(k)) || 0;
  if (n >= tope) return true;
  c.put(k, String(n + 1), 3600); return false;
}
function epiNota_(p, ses) {
  if (esRobot_(p)) { var x = bitLog_(p.tipo, p.detalle, p.usuario, p.extra); epiContarEnvio_("nota", p, ses); return x; }
  if (!ses) throw new Error("session");
  epiContarEnvio_("nota", p, ses);
  if (epiTope_("nota", ses, EPI_NOTAS_HORA_)) return { ok: false, tope: true };
  var corto = function (s, m) { return String(s == null ? "" : typeof s === "object" ? JSON.stringify(s) : s).slice(0, m); };
  return bitLog_(corto(p.tipo, 30), corto(p.detalle, 500), corto(p.usuario, 80) + " · " + epiCorreo_(ses.email), corto(p.extra, 1000));
}
