/* El código de acceso que sirve en una propiedad en una fecha. Es la MISMA cuenta que codigoVigente() de app.jsx, para que
   el correo automático de la ruta diga lo mismo que la pantalla y que el correo mandado desde la app. Es la única del Apps
   Script: quien necesite un código lo pide aquí. Si cambia una de las dos, .github/codigo-vigente.js falla.
   Orden: no usa código → ninguno · permanente → el fijo · el de la quincena · el semanal de antes · el de la limpieza, solo
   si a esa propiedad nunca se le ha cargado un código (si ya se le cargó, ese puede estar vencido y no se muestra). */

/* El lunes en que empieza la quincena de una fecha: bloques fijos de 14 días desde el lunes 1-ene-2024, en UTC. */
function quincenaLlave_(fecha) {
  var p = SCHED.lunesDe(String(fecha).slice(0, 10)).split("-"), base = Date.UTC(2024, 0, 1), dia = 86400000;
  var dias = Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - base) / dia);
  return new Date(base + Math.floor(dias / 14) * 14 * dia).toISOString().slice(0, 10);
}

function codigoVigente_(codigos, propiedad, fecha, deLaLimpieza) {
  codigos = codigos || {};
  var k = normProp_(propiedad), cfg = (codigos.__cfg || {})[k] || {};
  function limpio(x) { return String(x || "").trim(); }
  function del(periodo) { var c = codigos[periodo]; return c && typeof c === "object" ? limpio(c[k]) : ""; }
  if (cfg.mode === "none") return "";
  var fijo = cfg.mode === "permanent" ? limpio(cfg.permCode) : "";
  var c = fijo || del(quincenaLlave_(fecha)) || del(SCHED.lunesDe(String(fecha).slice(0, 10)));
  if (c) return c;
  var yaTuvo = Object.keys(codigos).some(function (periodo) { return periodo !== "__cfg" && del(periodo); });
  return yaTuvo ? "" : limpio(deLaLimpieza);
}

/* Los códigos guardados, o null si no se pudieron leer: sin ellos no se sabe cuál sirve y el correo sale sin código. */
function codigosGuardados_() {
  try {
    var c = getConfig().codigos || {};
    if (typeof c === "object") return c;
  } catch (e) { console.error("codigosGuardados_: no pude leer Config"); }
  try { bitLog_("error", "No pude leer los códigos de acceso: la ruta sale sin códigos.", "Sistema · correo"); } catch (e2) { }
  return null;
}
