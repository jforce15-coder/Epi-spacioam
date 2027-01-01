/* ═══ EL DINERO SE COMPRUEBA EN EL SERVIDOR ═══════════════════════════════════════════════════
   · Comprobantes: los guarda un administrador. Al entrar uno nuevo (o cambiar sus montos) se compara cada trabajo con su
     reporte y con la tarifa. Si algo no cuadra, se guarda igual y queda marcado («revisar») para el administrador principal,
     que lo quita con «Ya lo revisé». La marca la pone y la quita solo el servidor.
   · Reportes: borra un administrador, o la persona que lo mandó, el mismo día y si no está pagado. La fila no se quita: su
     categoría pasa a «Borrado» y la columna 28 guarda quién, cuándo y qué categoría tenía. Ninguna lectura la devuelve.
   Revisión: .github/lecturas-equipo.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_BORRADO_ = "Borrado", EPI_BORRADO_COL_ = 28;
function epiBorrado_(categoria) { return String(categoria || "") === EPI_BORRADO_; }

/* La parte de un comprobante que es dinero: si no cambió, no se vuelve a comparar. */
function epiMontosDe_(p) {
  return JSON.stringify([p.tipo || "lote", nq_(p.totalBruto), nq_(p.totalDescuento), nq_(p.totalNeto), (p.tecnicos || []).map(function (t) {
    return [epiCorreo_(t.vendorEmail), nq_(t.subtotal), nq_(t.adelanto), nq_(t.neto), (t.trabajos || []).map(function (x) { return [String(x.repId || ""), nq_(x.monto)]; })];
  })]);
}
function nq_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

/* Los reportes por id, solo sus columnas de datos (sin fotos). */
function epiReportesPorId_() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Reportes"), m = {};
  if (!sh || sh.getLastRow() < 2) return m;
  var pide = epiPedidos_(sh, 2, sh.getLastRow() - 1);
  sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues().forEach(function (f, i) { m[String(f[0])] = { falta: !!pide[i], propiedad: String(f[2] || ""), categoria: String(f[4] || ""), correo: epiCorreo_(f[5]), total: nq_(f[8]) }; });
  return m;
}
/* Lo que no cuadra de un comprobante de trabajos. Vacío si todo cuadra. */
function epiNoCuadra_(p, reps, equipo, props) {
  var no = [], q = function (n) { return "Q" + nq_(n); }, dif = function (a, b) { return Math.abs(nq_(a) - nq_(b)) > 0.01; }, bruto = 0, desc = 0, neto = 0, vistos = {};
  if (!/^(lote|individual)$/.test(String(p.tipo || "lote"))) return ["No es un pago de trabajos."];
  (p.tecnicos || []).forEach(function (t) {
    var suma = 0;
    (t.trabajos || []).forEach(function (x) {
      var r = reps[String(x.repId)], donde = String(x.propiedad || "—").slice(0, 60) + (x.fecha ? " · " + String(x.fecha).slice(0, 10) : ""), tarifa = 0;
      suma += nq_(x.monto);
      if (vistos[x.repId]) no.push(donde + ": el mismo trabajo sale dos veces."); vistos[x.repId] = 1;
      if (!r) { no.push(donde + ": no se encontró su reporte."); return; }
      if (epiBorrado_(r.categoria)) { no.push(donde + ": su reporte se borró."); return; }
      if (/da[ñn]os/i.test(r.categoria)) { if (nq_(x.monto)) no.push(donde + ": un reporte de daños no se paga."); return; }
      if (r.falta) no.push(donde + ": falta confirmar el monto.");
      props.forEach(function (c) { if (c && String(c.name || "") === r.propiedad && nq_(c.tarifaEspecial) > 0) tarifa = nq_(c.tarifaEspecial); });
      if (!tarifa) equipo.forEach(function (v) { if ([v.email, v.notifEmail].concat(v.prevEmails || []).some(function (e) { return e && epiCorreo_(e) === r.correo; })) tarifa = nq_(v.tarifaLimpieza); });
      if (r.total > 0) {
        if (dif(x.monto, r.total)) no.push(donde + ": el comprobante dice " + q(x.monto) + " y el reporte " + q(r.total) + ".");
        else if (/^limpieza/i.test(r.categoria) && tarifa > 0 && dif(r.total, tarifa)) no.push(donde + ": se pagó " + q(x.monto) + " y la tarifa es " + q(tarifa) + ".");
      } else if (dif(x.monto, tarifa)) no.push(donde + ": el comprobante dice " + q(x.monto) + (tarifa ? " y la tarifa es " + q(tarifa) + "." : " y el reporte no tiene monto."));
    });
    var quien = String(t.vendorName || "—").slice(0, 60);
    if (dif(suma, t.subtotal)) no.push(quien + ": los trabajos suman " + q(suma) + " y el subtotal dice " + q(t.subtotal) + ".");
    if (dif(Math.max(0, nq_(t.subtotal) - nq_(t.adelanto)), t.neto) || nq_(t.adelanto) < 0) no.push(quien + ": el neto no es el subtotal menos el adelanto.");
    bruto += nq_(t.subtotal); desc += nq_(t.adelanto); neto += nq_(t.neto);
  });
  if (dif(bruto, p.totalBruto) || dif(desc, p.totalDescuento) || dif(neto, p.totalNeto)) no.push("Los totales no son la suma de cada persona.");
  return no.length > 8 ? no.slice(0, 8).concat("Y " + (no.length - 8) + " más.") : no;
}
/* Pone o conserva la marca en cada comprobante que se va a guardar. ya: los guardados por clave; vistos: ids que el
   administrador principal acaba de revisar. Devuelve { lista, marcados }. */
function epiRevisarPagos_(lista, ya, vistos, equipo, props) {
  var reps = null, marcados = [], ok = {}; (vistos || []).forEach(function (id) { ok[String(id)] = 1; });
  return { lista: lista.map(function (p) {
    if (!p || typeof p !== "object") return p;
    var g = ya[pggClave_(p)], n = Object.assign({}, p); delete n.revisar;
    if (p.nomina || p.nomKey) return n;
    if (g && epiMontosDe_(g) === epiMontosDe_(p)) { if (g.revisar && !ok[String(g.id)]) n.revisar = g.revisar; return n; }
    reps = reps || epiReportesPorId_();
    var no = epiNoCuadra_(p, reps, equipo, props);
    if (no.length) { n.revisar = no; marcados.push({ id: p.id, folio: p.folio, motivos: no }); }
    return n;
  }), marcados: marcados };
}

/* ─── Borrar un reporte ───
   Con el candado del script, el mismo de guardar (deleteReport__base, Código.js): la fila se busca y se marca en un solo turno.
   Si la hoja está ocupada no se borra, y se dice. */
function epiBorrarReporte_(p, ses) {
  var L = epiLector_(p, ses, epiVendors_()), id = String(p.id == null ? "" : p.id), quien = (ses && ses.email) || "robot", no = "";
  if (!id) return { deleted: false };
  var r;
  try {
    r = deleteReport(id, function (sh, fila) {
      var f = sh.getRange(fila, 1, 1, 11).getValues()[0], correo = epiCorreo_(f[5]), dia = function (t) { return Utilities.formatDate(new Date(t), "GMT-6", "yyyy-MM-dd"); };
      if (epiBorrado_(f[4])) return { deleted: true, ya: true };
      if (L.nivel < 3) {
        var suyo = epiEsSuyo_(L, correo);
        var creado = Number(f[1]) || (f[1] instanceof Date ? f[1].getTime() : 0), pagado = f[9] === true || /^(true|verdadero|1|s[ií])$/i.test(String(f[9]));
        no = !suyo ? "Solo puedes borrar un reporte tuyo." : pagado ? "Ese reporte ya está pagado: lo borra un administrador." : !creado || dia(creado) !== dia(Date.now()) ? "Ese reporte ya no es de hoy: lo borra un administrador." : "";
        if (no) throw new Error(no);
      }
      return epiMarcarBorrado_(sh, fila, quien);
    });
  } catch (e) { if (no) bitLog_("reportes", "No se borró el reporte " + id + ": " + no, (ses && ses.email) || "equipo"); throw e; }
  if (r.deleted && !r.ya) bitLog_("reportes", "Reporte " + id + " borrado. La fila queda en la hoja.", quien);
  return r;
}
/* Marca la fila: su categoría pasa a «Borrado» y la columna 28 guarda quién, cuándo y qué categoría tenía. Con el candado puesto. */
function epiMarcarBorrado_(sh, fila, por) {
  var categoria = sh.getRange(fila, 5).getValue();
  if (epiBorrado_(categoria)) return { deleted: true, ya: true };
  if (sh.getMaxColumns() < EPI_BORRADO_COL_) sh.insertColumnsAfter(sh.getMaxColumns(), EPI_BORRADO_COL_ - sh.getMaxColumns());
  if (!String(sh.getRange(1, EPI_BORRADO_COL_).getValue() || "")) sh.getRange(1, EPI_BORRADO_COL_).setValue("borrado");
  sh.getRange(fila, EPI_BORRADO_COL_).setValue(JSON.stringify({ por: por, en: new Date().toISOString(), categoria: categoria }));
  sh.getRange(fila, 5).setValue(EPI_BORRADO_);
  cacheBump_();
  return { deleted: true };
}
