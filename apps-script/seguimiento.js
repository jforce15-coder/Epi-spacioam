/* ═══ SEGUIMIENTO DE UN REPORTE ══════════════════════════════════════════════════════════════
   El estado de un daño, su urgencia, el mantenimiento o la visita programados, la unión de duplicados y las notas van en
   JSON en su propia columna de «Reportes»: la 30, con el título «seguimiento» (la 28 y la 29 quedan para otros datos del
   reporte). Si esa columna tiene otro título, no se escribe y se dice.
   · Cada guardado cambia solo las llaves que trae, sobre lo que la celda dice en ese momento y con el candado del script:
     una llave que no viene se conserva y una vacía se borra. Las notas se suman, no se reemplazan.
   · Quién cambia qué (segCambios_) y quién lee qué (segVe_) lo decide el papel de la sesión (epiLector_, lecturas.js).
   Revisión: .github/seguimiento-reporte.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var SEG_COL_ = 30, SEG_TITULO_ = "seguimiento";
var SEG_LLAVES_ = ["dmgStatus", "urgencia", "mantProgramado", "visitaProgramada", "dmgMergedInto", "dmgMerge", "dmgComments", "provComments", "qaDuda", "qaAclaracion", "vendorId"];
/* Lo que cambia supervisión en cualquier reporte; administración cambia todas. Las demás personas: segCambios_. */
var SEG_SUPERVISA_ = ["dmgStatus", "urgencia", "dmgMergedInto", "dmgMerge", "dmgComments"];
var SEG_TEXTO_ = 600, SEG_NOTAS_ = 40, SEG_NOTAS_VEZ_ = 5, SEG_CELDA_ = 45000;   // una celda guarda hasta 50,000

function epiTexto_(x, n) { return String(x == null ? "" : x).slice(0, n); }
function epiDia_(x) { x = epiTexto_(x, 10); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : ""; }
function epiFilaReporte_(sh, id) {
  var n = sh.getLastRow() - 1; if (n < 1) return 0;
  var i = sh.getRange(2, 1, n, 1).getValues().findIndex(function (f) { return String(f[0]) === String(id); }); return i < 0 ? 0 : i + 2;
}
function epiEsSuyo_(L, correo) {
  correo = epiCorreo_(correo);
  return !!correo && L.propias.some(function (v) { return [v.email, v.notifEmail].concat(v.prevEmails || []).some(function (e) { return e && epiCorreo_(e) === correo; }); });
}

/* La columna, por su título. Sin ella: 0, o la crea si «crear». Con otro título, o con algo escrito aunque no tenga título: 0 al
   leer y error al escribir. */
function segColumna_(sh, crear) {
  var max = sh.getMaxColumns();
  if (max >= SEG_COL_) {
    var tit = sh.getRange(1, SEG_COL_, 1, max - SEG_COL_ + 1).getValues()[0], i = tit.indexOf(SEG_TITULO_);
    if (i >= 0) return SEG_COL_ + i;
    /* Sin título, solo se estrena si está vacía de arriba a abajo. */
    var n = crear ? sh.getLastRow() - 1 : 0, usada = n > 0 && sh.getRange(2, SEG_COL_, n, 1).getValues().some(function (f) { return f[0] !== "" && f[0] !== null; });
    if (String(tit[0] || "") || usada) { if (crear) throw new Error("La columna " + SEG_COL_ + " de «Reportes» tiene otro título" + (usada && !tit[0] ? " o datos sin título" : "") + ": el seguimiento no se guardó."); return 0; }
  }
  if (!crear) return 0;
  if (max < SEG_COL_) sh.insertColumnsAfter(max, SEG_COL_ - max);
  sh.getRange(1, SEG_COL_).setValue(SEG_TITULO_);
  return SEG_COL_;
}
function segLeerCelda_(x) {
  var o = null, r = {}; try { o = x ? JSON.parse(String(x)) : null; } catch (e) {}
  if (o && typeof o === "object") SEG_LLAVES_.forEach(function (k) { if (o[k] !== undefined && o[k] !== null && o[k] !== "") r[k] = o[k]; });
  return r;
}
/* El seguimiento de n filas desde una: una lista de objetos (vacíos si todavía no hay columna). */
function segFilas_(sh, desde, n) {
  var c = n > 0 ? segColumna_(sh, false) : 0;
  return c ? sh.getRange(desde, c, n, 1).getValues().map(function (f) { return segLeerCelda_(f[0]); }) : [];
}

/* Un valor con la forma y el largo de su llave: null = vacío (se borra) · undefined = no sirve (no cambia nada). */
function segLimpio_(k, v) {
  if (v === null || v === undefined || v === "") return null;
  var id = function (x) { return typeof x === "number" && isFinite(x) ? x : typeof x === "string" && /^[A-Za-z0-9_\-]{1,60}$/.test(x) ? x : ""; };
  if (k === "dmgStatus") return /^(pendiente|proceso|resuelto)$/.test(String(v)) ? String(v) : undefined;
  if (k === "urgencia") return /^(alta|media|baja)$/.test(String(v)) ? String(v) : undefined;
  if (k === "qaDuda" || k === "qaAclaracion") return typeof v === "string" ? epiTexto_(v, SEG_TEXTO_) : undefined;
  if (k === "dmgMergedInto" || k === "vendorId") return id(v) || undefined;
  if (k === "dmgMerge") return Array.isArray(v) ? v.map(id).filter(function (x) { return x !== ""; }).slice(0, 60) : undefined;
  if (k === "dmgComments" || k === "provComments") return Array.isArray(v) ? v.filter(function (c) { return c && typeof c === "object" && c.texto && id(c.id) !== ""; }).map(function (c) {
    var o = { id: id(c.id), autor: epiTexto_(c.autor, 80), fecha: epiTexto_(c.fecha, 20), texto: epiTexto_(c.texto, SEG_TEXTO_) }; if (c.rol) o.rol = epiTexto_(c.rol, 30); return o;
  }) : undefined;
  if (typeof v !== "object" || !epiDia_(v.fecha)) return undefined;   // mantProgramado y visitaProgramada
  var p = { fecha: epiDia_(v.fecha), email: epiCorreo_(v.email).slice(0, 120), nombre: epiTexto_(v.nombre, 120), programadoEn: epiTexto_(v.programadoEn, 20), nota: epiTexto_(v.nota, SEG_TEXTO_) };
  if (v.oferta) p.oferta = epiTexto_(v.oferta, 60); return p;
}
/* Las notas guardadas más las nuevas (hasta SEG_NOTAS_VEZ_ por guardado). firma: quién las escribe, cuando lo pone el servidor. */
function segNotas_(antes, llegan, firma) {
  var hay = {}, viva = Array.isArray(antes) ? antes : []; viva.forEach(function (c) { if (c) hay[String(c.id)] = 1; });
  var nuevas = llegan.filter(function (c) { return !hay[String(c.id)]; }).slice(-SEG_NOTAS_VEZ_).map(function (c) { return firma ? Object.assign({}, c, firma) : c; });
  return nuevas.length ? viva.concat(nuevas).slice(-SEG_NOTAS_) : viva;
}

/* Quién escribe una nota: la persona de la sesión. El robot del Hub no tiene sesión y dice de parte de quién va. */
function segFirma_(L) {
  if (L.nivel < 2 || !L.correo) return null;
  var v = L.propias[0] || {}, n = v.name || [v.primerNombre, v.primerApellido].filter(Boolean).join(" ");
  return L.nivel === 2 ? { autor: epiTexto_(n || "Supervisión", 80), rol: "Supervisión" } : { autor: epiTexto_(n || "Administración", 80), rol: "Admin" };
}
/* Un daño resuelto solo vuelve a abrirse desde una pantalla que ya lo veía resuelto: lo dice en «_segDe» (segSolo, app.jsx).
   Una que cargó antes, o una versión anterior de la página, no lo cambia. */
function segRegresa_(antes, r) {
  if (!antes || antes.dmgStatus !== "resuelto" || !r || !Object.prototype.hasOwnProperty.call(r, "dmgStatus")) return false;
  return segLimpio_("dmgStatus", r.dmgStatus) !== "resuelto" && !(r._segDe && r._segDe.dmgStatus === "resuelto");
}
/* Lo que un guardado cambia, según quién lo manda. antes: el seguimiento de la celda · r: lo que llega · v: el reporte guardado
   (o nada si es nuevo) · L: epiLector_. Devuelve solo las llaves que cambian.
   · Administración (y el robot): todas. · Supervisión: SEG_SUPERVISA_, y en lo que no es suyo aclara o limpia una duda.
   · La persona del reporte: su duda sobre una corrección. · Quien puede hacer visitas: la suya, y marcar resuelto lo que visita. */
function segCambios_(antes, r, v, L) {
  var out = {}, suyo = !!v && epiEsSuyo_(L, v.reportadoPor), firma = segFirma_(L);
  var visita = !!v && /da[ñn]os/i.test(String(v.categoria || "")) && L.propias.some(function (x) { return x.puedeVisitas === true && x.active !== false; });
  var mia = function (x) { return !!x && epiEsSuyo_(L, x.email); };
  var puede = function (k, n) {
    if (L.nivel >= 3) return true;
    if (!L.nivel || !v) return false;
    if (L.nivel === 2 && (SEG_SUPERVISA_.indexOf(k) >= 0 || (!suyo && (k === "qaAclaracion" || (k === "qaDuda" && n === null))))) return true;
    if (suyo && v.qaStatus === "correccion" && (k === "qaDuda" ? n !== null : k === "qaAclaracion" && n === null && !!segLimpio_("qaDuda", r.qaDuda) && r.qaDuda !== antes.qaDuda)) return true;
    if (visita && k === "visitaProgramada") return n === null ? mia(antes[k]) : mia(n) && (!antes[k] || mia(antes[k]));
    return visita && k === "dmgStatus" && n === "resuelto" && mia(antes.visitaProgramada);
  };
  SEG_LLAVES_.forEach(function (k) {
    if (!Object.prototype.hasOwnProperty.call(r || {}, k)) return;
    var n = segLimpio_(k, r[k]); if (n === undefined || !puede(k, n)) return;
    if (k === "dmgStatus" && segRegresa_(antes, r)) return;
    if (/Comments$/.test(k)) n = segNotas_(antes[k], n || [], firma);
    if (!epiIgual_(n, antes[k])) out[k] = n;
  });
  return out;
}
/* Escribe en la celda de una fila lo que devuelva cambia(antes). Va siempre con el candado puesto: la celda se lee aquí adentro. */
function segEscribir_(sh, fila, cambia) {
  var c = segColumna_(sh, false), antes = c ? segLeerCelda_(sh.getRange(fila, c).getValue()) : {}, pone = cambia(antes) || {}, llaves = Object.keys(pone);
  if (!llaves.length) return false;
  c = c || segColumna_(sh, true);
  var o = Object.assign({}, antes); llaves.forEach(function (k) { o[k] = pone[k]; });
  o = segLeerCelda_(JSON.stringify(o));
  var t = JSON.stringify(o);
  while (t.length > SEG_CELDA_) {   // las notas más viejas dejan lugar a las nuevas
    var larga = (o.dmgComments || []).length >= (o.provComments || []).length ? "dmgComments" : "provComments"; if (!(o[larga] || []).length) break;
    o[larga] = o[larga].slice(1); t = JSON.stringify(o);
  }
  sh.getRange(fila, c).setValue(Object.keys(o).length ? t : "");
  return true;
}

/* Lo que cada quien recibe al leer reportes (getAll y getReport). Administración y el robot del Hub, todo. Supervisión,
   todo menos las notas al proveedor. Los demás, lo suyo; quien puede hacer visitas ve además si un daño sigue abierto y si ya tiene día, sin de quién es. */
function segPara_(r, p, ses) {
  if (!r || esRobot_(p)) return r;
  var L = epiLector_(p, ses, epiListaDe_(getConfig({ slim: true }))); if (L.nivel >= 3) return r;
  if (r.reports) return Object.assign({}, r, { reports: r.reports.map(function (x) { return segVe_(x, L); }) });
  return r.report ? Object.assign({}, r, { report: segVe_(r.report, L) }) : r;
}
function segVe_(rep, L) {
  if (L.nivel === 2) { var s = Object.assign({}, rep); delete s.provComments; return s; }
  var o = Object.assign({}, rep), ve = {}, da = function (k) { if (rep[k] !== undefined) ve[k] = rep[k]; };
  SEG_LLAVES_.forEach(function (k) { delete o[k]; });
  var suyo = L.nivel > 0 && (epiEsSuyo_(L, rep.reportadoPor) || (!!rep.vendorId && L.propias.some(function (v) { return String(v.id) === String(rep.vendorId); })));
  var va = ["mantProgramado", "visitaProgramada"].filter(function (k) { return L.nivel > 0 && rep[k] && epiEsSuyo_(L, rep[k].email); }); va.forEach(da);
  if (suyo) ["qaDuda", "qaAclaracion", "vendorId"].forEach(da);
  if (suyo || va.length) da("dmgStatus");
  if (/da[ñn]os/i.test(String(rep.categoria || "")) && L.propias.some(function (v) { return v.puedeVisitas === true && v.active !== false; })) {
    da("dmgStatus"); da("dmgMergedInto");
    ["mantProgramado", "visitaProgramada"].forEach(function (k) { if (rep[k] && !ve[k]) ve[k] = { fecha: rep[k].fecha }; });
  }
  return Object.assign(o, ve);
}
