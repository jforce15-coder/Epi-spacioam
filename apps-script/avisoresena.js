/* ═══ AVISO DE UNA RESEÑA NUEVA ═══════════════════════════════════════════════════════════════
   Hospitable avisa al instante (webhook review.created). El aviso dice QUÉ reseña mirar y nada más: la nota, el comentario,
   la propiedad y la fecha se leen de Hospitable con la llave que Epi ya tiene, y eso es lo que se guarda.
   Apps Script no recibe encabezados ni la IP de quien llama: por eso se vuelve a leer en lugar de comprobar una firma.
     1º por su reserva · 2º por su propiedad · 3º entre las reservas de los últimos 60 días (el camino de cada noche)
   Con tope por hora. Lo que un aviso no alcance a traer llega con cronSyncReviews (4-5 a. m.), que relee el año entero.
   Revisión: .github/aviso-resena.js
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
var RVA_HORA_ = 30;            // avisos que se atienden por hora
var RVA_RECIENTES_HORA_ = 3;   // de esos, cuántos pueden recorrer las reservas recientes
var RVA_DIAS_ = 60;
var RVA_BASE_ = "https://public.api.hospitable.com/v2/";

/* Solo los identificadores del aviso, y solo si tienen forma de identificador. */
function rvAvisoIds_(p) {
  var limpio = function (v) { v = v == null ? "" : String(v); return /^[A-Za-z0-9-]{6,64}$/.test(v) ? v : ""; };
  var de = function (x) { return x && typeof x === "object" ? (x.data && typeof x.data === "object" ? x.data : x) : {}; };
  var rv = de(p.review || p), res = de(rv.reservation || (p.data && p.data.reservation)), prop = de(rv.property || res.property || (Array.isArray(res.properties) && res.properties[0]));
  return {
    review: limpio(rv.id || rv.uuid),
    reserva: limpio(res.id || res.uuid || rv.reservation_id || rv.reservation_uuid),
    propiedad: limpio(prop.id || prop.uuid || rv.property_id || res.property_id)
  };
}
function rvAvisoTope_(que, tope) {
  var c = CacheService.getScriptCache(), k = "rva_" + que + "_" + Math.floor(Date.now() / 3600000), n = Number(c.get(k) || 0);
  if (n >= tope) return false;
  c.put(k, String(n + 1), 3700);
  return true;
}
function rvAvisoLeer_(p) {
  var id = rvAvisoIds_(p), c = CacheService.getScriptCache(), visto = "rva_id_" + (id.review || id.reserva);
  if (!id.review && !id.reserva) return { guardadas: 0, como: "sin identificador" };
  if (c.get(visto)) return { guardadas: 0, como: "ya se leyó hace un momento" };   // Hospitable repite el aviso si tarda la respuesta
  if (!rvAvisoTope_("avisos", RVA_HORA_)) return { guardadas: 0, como: "tope por hora: llega en la lectura de la noche" };
  var token = HOSPITABLE_TOKEN || PropertiesService.getScriptProperties().getProperty("HOSPITABLE_TOKEN") || "";
  if (!token) return { guardadas: 0, como: "falta HOSPITABLE_TOKEN" };
  var como = "por su reserva", lista = rvAvisoPorReserva_(token, id);
  if (!lista.length) { como = "por su propiedad"; lista = rvAvisoPorPropiedad_(token, id); }
  if (!lista.length) {
    if (!rvAvisoTope_("recientes", RVA_RECIENTES_HORA_)) return { guardadas: 0, como: "no está en su reserva ni en su propiedad: llega en la lectura de la noche" };
    var props = rvProperties_(token), t = props.uuids.length ? rvFetchAll_(token, props, RVA_DIAS_) : { ok: false };
    como = "entre las recientes"; lista = (t.ok && t.reviews) || [];
  }
  if (!lista.length) return { guardadas: 0, como: "Hospitable no la tiene" };
  rvUpsertSheet_(lista);
  saveConfig("reviews_sync", new Date().toISOString());
  c.put(visto, "1", 600);
  return { guardadas: lista.length, como: como };
}
function rvAvisoPorReserva_(token, id) {
  if (!id.reserva) return [];
  var r = rvGet_(token, RVA_BASE_ + "reservations/" + id.reserva + "?include=review,guest,properties");
  var d = r.code === 200 && r.json && r.json.data, n = d ? rvFromReview_(rvExtractReview_(d, r.json), {}, d) : null;
  return n && n.propiedad ? [n] : [];
}
function rvAvisoPorPropiedad_(token, id) {
  if (!id.propiedad || !id.review) return [];
  var r = rvGet_(token, RVA_BASE_ + "properties/" + id.propiedad + "/reviews?include=guest,reservation,property&per_page=50");
  var rv = (r.code === 200 && r.json && Array.isArray(r.json.data) ? r.json.data : []).filter(function (x) { return x && String(x.id || x.uuid) === id.review; })[0];
  if (!rv) return [];
  var de = function (x) { return (x && x.data) || x || {}; };
  var n = rvFromReview_(Object.assign({}, rv, { reservation: Object.assign({}, de(rv.reservation), { property: de(rv.property) }) }), {}, null);
  return n && n.propiedad ? [n] : [];
}
/* La hoja Reviews se lee, se borra y se escribe entera: uno a la vez, o dos avisos juntos se pisan. */
function rvConCandado_(hacer) {
  var lock = LockService.getScriptLock(), mio = !lock.hasLock();
  if (mio) lock.waitLock(25000);
  try { var r = hacer(); SpreadsheetApp.flush(); return r; } finally { if (mio) lock.releaseLock(); }
}
