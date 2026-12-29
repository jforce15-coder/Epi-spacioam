/* ═══ DIRECCIONES QUE SE GUARDAN ══════════════════════════════════════════════════════════════
   La dirección de una factura, una foto, un video, una firma o un comprobante se guarda solo si se puede abrir: https
   (http pasa a https) o un archivo que Epi mismo arma (foto, video, audio, PDF). Con otra cosa el reporte, el adelanto o el
   pago se guarda igual, con esa dirección vacía. Es la misma regla de epiEnlace en app.jsx: si cambia una, cambia la otra.
   Lo que ya estaba guardado con una dirección buena queda igual. Revisión: .github/textos-documentos.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_RX_ARCHIVO_ = /^data:(image\/(?!svg)[a-z0-9.+-]+|video\/[a-z0-9.+-]+|audio\/[a-z0-9.+-]+|application\/(pdf|octet-stream))[;,]/i;
var EPI_RX_ES_DIR_ = /^(url|data|src|href|firma|ducha|inodoro|foto\w*|dpiPhoto|qaFotos)$/;   // los campos que llevan una dirección
function epiEnlace_(u) {
  if (typeof u !== "string") return "";
  u = u.trim();
  if (EPI_RX_ARCHIVO_.test(u.slice(0, 120))) return u;
  return /^https?:\/\/[^\s<>"`\\]+$/i.test(u) ? u.replace(/^http:/i, "https:") : "";
}
/* Copia de x con sus direcciones revisadas. Lo que no es una dirección (nombres, notas, montos) sale igual. */
function epiConEnlaces_(x, esDir) {
  if (typeof x === "string") return !esDir || x === "" ? x : epiEnlace_(x);
  if (Array.isArray(x)) return x.map(function (y) { return epiConEnlaces_(y, esDir); });
  if (!x || typeof x !== "object" || x instanceof Date) return x;
  var o = {};
  Object.keys(x).forEach(function (k) { o[k] = epiConEnlaces_(x[k], EPI_RX_ES_DIR_.test(k)); });
  return o;
}
