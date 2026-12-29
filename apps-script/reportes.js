/* ═══ LO QUE LLEGA DEL TELÉFONO ══════════════════════════════════════════════════════════════
   · Cuenta diaria de envíos: cuántos reportes, archivos y notas de bitácora llegan con sesión y sin ella. Solo números por
     día (propiedad EPI_ENVIOS, 45 días): nada de quién, qué ni de dónde. Se pide con la acción «cuentaEnvios» (el robot del
     Hub o el administrador principal).
   Revisión: .github/lecturas-equipo.js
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
   El reporte se guarda como siempre. Su seguimiento (estado del daño, urgencia, notas…) va aparte, en su propia columna, y
   cada papel cambia lo suyo: seguimiento.js. Si el seguimiento no quedó, la respuesta lo dice y el reporte se queda. */
function epiGuardarReporte_(p, ses) {
  var r = p.data; if (typeof r === "string") { try { r = JSON.parse(r); } catch (e) {} }
  if (!r || typeof r !== "object" || !SEG_LLAVES_.some(function (k) { return r[k] !== undefined; })) return saveReport(r);
  var L = epiLector_(p, ses, epiVendors_());
  var regresa = false, res = saveReport(r, function (antes, v) { regresa = !!r._segDe && L.nivel >= 2 && segRegresa_(antes, r); return segCambios_(antes, r, v, L); });
  if (res.seguimiento === "ocupado" && (L.nivel >= 3 || res.action === "updated")) throw new Error("El reporte quedó guardado, pero su seguimiento no. Se intenta otra vez.");
  if (res.seguimiento && res.seguimiento !== "ocupado") res.aviso = "El reporte quedó guardado. Su seguimiento (estado y notas) no: " + res.seguimiento;
  else if (regresa) res.aviso = "El reporte quedó guardado. Otra persona ya había marcado este daño como resuelto, así que sigue resuelto. Recarga para verlo.";
  delete res.seguimiento; return res;
}
