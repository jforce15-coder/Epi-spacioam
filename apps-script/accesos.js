/* ═══ ¿TODOS PUEDEN ENTRAR CON SU CUENTA? ════════════════════════════════════════════════════
   Cuenta, solo con números, cuántas personas activas del equipo todavía no pueden entrar a Epi con su cuenta de Spacio AM
   (Control de usuarios): sin cuenta, sin permiso de Epi, suspendidas o que nunca crearon su contraseña. Sin nombres ni correos.
   Se ve en Configuración › Seguridad › «Comprobar mi papel» (administrador principal) o con la acción «cuentaAccesos» (robot).
   Antes de publicar un cambio que pida la cuenta para leer, «faltan» tiene que estar en cero.
   Revisión: .github/permisos-equipo.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
function epiControl_() {
  var data = SpreadsheetApp.openById(CONTROL_USUARIOS_ID_).getSheetByName("Usuarios").getDataRange().getValues(), H = {}, m = {}, alt = {};
  data[0].forEach(function (c, i) { H[String(c).trim()] = i; });
  data.slice(1).forEach(function (f) {
    var x = { estado: epiCorreo_(f[H.estado]), epi: String(f[H.perm_epi] || "").trim(), hash: String(f[H.password_hash] || "") }, e = String(f[H.email] || "").replace(/\s+/g, "").toLowerCase();
    if (e && !m[e]) m[e] = x;
    if (H.email_alterno != null) String(f[H.email_alterno] || "").toLowerCase().split(/[\s,;]+/).forEach(function (o) { if (o && !alt[o]) alt[o] = x; });
  });
  return function (correo) { correo = epiCorreo_(correo).replace(/\s+/g, ""); return correo ? m[correo] || alt[correo] || null : null; };
}
function epiCuentaAccesos_() {
  try {
    var busca = epiControl_(), r = { activos: 0, listos: 0, sinCuenta: 0, sinPermiso: 0, suspendidos: 0, sinClaveNueva: 0, faltan: 0 };
    epiVendors_().forEach(function (v) {
      if (!v || v.active === false) return;
      var u = busca(v.email); r.activos++;
      if (!u) r.sinCuenta++; else if (u.estado === "suspendido") r.suspendidos++; else if (!u.epi) r.sinPermiso++; else if (!u.hash) r.sinClaveNueva++; else r.listos++;
    });
    r.faltan = r.activos - r.listos; return r;
  } catch (e) { console.warn("epiCuentaAccesos_: " + e); return { error: "No se pudo leer Control de usuarios." }; }
}
function epiCuentaAccesosDe_(p, ses) {
  if (!esRobot_(p) && !(ses && epiEsPrincipal_(ses, epiVendors_()))) throw new Error("La cuenta la ve el administrador principal.");
  return epiCuentaAccesos_();
}
/* Al entrar con la contraseña anterior de Epi: ¿su cuenta todavía no abre con esa? true solo si es seguro (sin contraseña, o
   con otra). Así la pantalla pide crear la nueva sin gastar un intento del login. */
function epiCuentaOtraClave_(correo, clave) {
  try {
    var u = epiControl_()(correo); if (!u) return false;
    return !u.hash || (/^v2\$/.test(u.hash) && !epiHashOk_(u.hash, clave));
  } catch (e) { return false; }
}
