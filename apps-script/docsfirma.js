/* ═══ ¿ESTÁ FIRMADO EN DOCS? ═════════════════════════════════════════════════════════════════
   Un adelanto propio pasa de «por firmar» a «por depositar» cuando el contrato está firmado en Docs. Lo pregunta el
   servidor, con el número de contrato que está guardado: la pantalla solo avisa que ya toca preguntar. Si Docs no contesta,
   o algo no coincide, sigue «por firmar» y la pantalla vuelve a preguntar sola.
   Se pregunta con la sesión de quien pide: Docs le entrega a cada persona su propio contrato. Si el script tiene la propiedad
   DOCS_TOKEN (la de Docs), va también.
   Revisión: .github/lecturas-equipo.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_DOCS_URL_ = "https://script.google.com/macros/s/AKfycbxcz_zjz39kRCfwQLLIk7HugqwqNGe2VKpf8okRemCrDvoVEgVCezeou9w5pfNjuXlE/exec";
/* Los contratos de sus adelantos que la pantalla da por firmados: { id del adelanto: contrato }. Como mucho 3 por pedido. */
function epiContratos_(llega, L, session) {
  var piden = {}, r = {};
  llega.forEach(function (n) { if (n && n.id != null && !n._r && (n.status === "por_depositar" || (n.docs && n.docs.estado === "firmado"))) piden[String(n.id)] = 1; });
  if (!Object.keys(piden).length) return r;
  epiListaViva_("adelantos").filter(function (a) { return a && a.status === "por_firmar" && a.docs && a.docs.id && piden[String(a.id)] && L.mio(a.vendorEmail, a.vendorName); }).slice(0, 3)
    .forEach(function (a) { var d = epiContratoDeDocs_(a, session); if (d) r[String(a.id)] = d; });
  return r;
}
function epiContratoDeDocs_(a, session) {
  var id = String(a.docs.id), c = CacheService.getScriptCache(), k = "docsno_" + id.slice(0, 100);
  if (!/^[A-Za-z0-9_\-]+$/.test(id) || c.get(k)) return null;
  var llave = PropertiesService.getScriptProperties().getProperty("DOCS_TOKEN");
  if (!llave && !session) return null;
  var pide = { action: "getDoc", id: id, session: String(session || "") }; if (llave) pide.token = llave;
  try {
    var j = JSON.parse(uf_(EPI_DOCS_URL_, { method: "post", contentType: "text/plain;charset=utf-8", payload: JSON.stringify(pide), muteHttpExceptions: true, followRedirects: true }).getContentText());
    if (j && j.ok && epiFirmaVale_(j.doc, a)) return j.doc;
    if (j && !j.ok) console.warn("epiContratoDeDocs_: Docs respondió «" + String(j.error).slice(0, 40) + "»");
  } catch (e) { console.warn("epiContratoDeDocs_: no contestó"); }
  c.put(k, "1", 45); return null;   // la pantalla pregunta cada minuto
}
/* ¿Ese contrato es el de este adelanto, por el mismo monto, y lo firmó la persona? { en, certificado } o null. Puro. */
function epiFirmaVale_(d, a) {
  if (!d || !a || !a.docs || String(d.id) !== String(a.docs.id) || d.tipo !== "emp_adelanto" || String(d.epiAdelantoId) !== String(a.id) || d.estado !== "firmado") return null;
  var x = d.data || {}, num = function (v) { return Math.round((parseFloat(String(v == null ? "" : v).replace(/[^\d.]/g, "")) || 0) * 100); };
  if (!num(a.monto) || num(x.adelMonto) !== num(a.monto) || num(x.adelCuotas) !== num(a.cuotas)) return null;
  var suya = (Array.isArray(d.firmantes) ? d.firmantes : []).filter(function (f) { return f && f.firma && f.firma.img && epiCorreo_(a.vendorEmail) && epiCorreo_(f.email) === epiCorreo_(a.vendorEmail); })[0];
  if (!suya) return null;
  var t = new Date(suya.firma.ts).getTime(); return { en: t > 0 ? t : Date.now(), certificado: String(d.certificado || "").slice(0, 200) };
}
