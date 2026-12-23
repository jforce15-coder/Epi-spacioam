/* ═══ AVISOS PUSH DE EPI (Epi como Oscar, paso 1 · T1; 23-dic-2026) ══════════════════════════════════════════
   El técnico instala Epi en la pantalla de inicio, activa los avisos y su teléfono queda en OneSignal con el
   external_id «epi_<id del técnico>» (nunca el correo). Desde aquí se le manda un aviso a uno o varios técnicos.

   · Apagado hasta que estén las dos llaves en las Propiedades del script: ONESIGNAL_EPI_APP_ID y ONESIGNAL_EPI_KEY
     (una app de OneSignal propia para epi.spacioam.com). Sin ellas, pushEpi_ no manda nada y responde «sin_llaves».
   · Apps Script no puede firmar Web Push propio (VAPID pide ES256): por eso OneSignal, como el Hub.
   · Nada sale por WhatsApp a los técnicos en este paso (spec R-11).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var PUSH_EPI_PREFIJO_ = "epi_";
var PUSH_EPI_AVISOS_PROP_ = "EPI_AVISOS";

function pushEpiLlaves_() {
  var p = PropertiesService.getScriptProperties();
  return { app: p.getProperty("ONESIGNAL_EPI_APP_ID") || "", key: p.getProperty("ONESIGNAL_EPI_KEY") || "" };
}

/* Puro: el external_id de un técnico. Solo letras, números, guion y guion bajo. */
function pushEpiAlias_(vendorId) {
  var id = String(vendorId == null ? "" : vendorId).replace(/[^A-Za-z0-9_-]/g, "");
  return id ? PUSH_EPI_PREFIJO_ + id : "";
}

/* Puro: el cuerpo que se manda a OneSignal (sin correos ni teléfonos en el texto). */
function pushEpiCuerpo_(app, aliases, titulo, cuerpo, url) {
  var limpio = function (s, n) {
    return String(s || "").replace(/\s+/g, " ").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "").replace(/\+?\d[\d\s-]{7,}\d/g, "").trim().slice(0, n);
  };
  var t = limpio(titulo, 90) || "Epi", b = limpio(cuerpo, 300) || t;
  return { app_id: app, target_channel: "push", include_aliases: { external_id: aliases },
    headings: { en: t, es: t }, contents: { en: b, es: b }, url: url || "https://epi.spacioam.com/", ttl: 7200 };
}

/* Manda un aviso push a los técnicos (ids de vendors). { ok, enviados } o { ok:false, error }. */
function pushEpi_(vendorIds, titulo, cuerpo, url) {
  var ll = pushEpiLlaves_();
  if (!ll.app || !ll.key) return { ok: false, error: "sin_llaves" };
  var aliases = (vendorIds || []).map(pushEpiAlias_).filter(Boolean);
  if (!aliases.length) return { ok: false, error: "sin_destino" };
  var body = pushEpiCuerpo_(ll.app, aliases, titulo, cuerpo, url);
  /* Llaves nuevas (os_v2_…) usan «Key»; las REST API Key antiguas, «Basic». Si OneSignal rechaza una, la otra. */
  var enviar = function (pref) {
    return uf_("https://api.onesignal.com/notifications", { method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { Authorization: pref + " " + ll.key }, payload: JSON.stringify(body) });
  };
  try {
    var p1 = /^os_v2_/.test(ll.key) ? "Key" : "Basic", r = enviar(p1);
    if (r.getResponseCode() === 401 || r.getResponseCode() === 403) r = enviar(p1 === "Key" ? "Basic" : "Key");
    var j = {}; try { j = JSON.parse(r.getContentText() || "{}"); } catch (e) { }
    var ok = r.getResponseCode() < 300 && !!j.id;
    try { bitLog_("push", (ok ? "aviso enviado" : "aviso no salió") + " · " + String(body.headings.es).slice(0, 60), "epi", { n: aliases.length, code: r.getResponseCode() }); } catch (e2) { }
    return ok ? { ok: true, enviados: aliases.length } : { ok: false, error: "onesignal_" + r.getResponseCode() };
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 160) };
  }
}

/* La app pide el id público de la app de OneSignal (no es secreto). Sin llaves, vacío: la app no muestra «Activa los avisos». */
function pushEpiConfig_() {
  var ll = pushEpiLlaves_();
  return { appId: ll.app && ll.key ? ll.app : "" };
}

/* Quién tiene los avisos activos, para Ajustes › Equipo. { <vendorId>: { estado, fecha } } */
function pushEpiAvisosLeer_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(PUSH_EPI_AVISOS_PROP_) || "{}") || {}; } catch (e) { return {}; }
}
function pushEpiRegistrar_(vendorId, estado) {
  var id = String(vendorId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!id || !epiVendors_().some(function (v) { return String(v.id) === id && v.active !== false; })) return { ok: false, error: "tecnico" };
  var e = ["activo", "bloqueado", "instalar", "no"].indexOf(estado) >= 0 ? estado : "no";
  var lock = LockService.getScriptLock(); try { lock.waitLock(10000); } catch (x) { }
  try {
    var m = pushEpiAvisosLeer_();
    m[id] = { estado: e, fecha: Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd HH:mm") };
    PropertiesService.getScriptProperties().setProperty(PUSH_EPI_AVISOS_PROP_, JSON.stringify(m));
    return { ok: true };
  } finally { try { lock.releaseLock(); } catch (x2) { } }
}

/* El aviso de prueba: un texto fijo, como mucho uno por minuto por técnico. */
function pushEpiPrueba_(vendorId) {
  var id = String(vendorId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!id) return { ok: false, error: "tecnico" };
  var c = CacheService.getScriptCache(), k = "pushprueba_" + id;
  if (c.get(k)) return { ok: false, error: "espera_un_minuto" };
  c.put(k, "1", 60);
  return pushEpi_([id], "Prueba de Epi", "Tus avisos de Epi ya llegan. Aquí te van a llegar los trabajos.", "https://epi.spacioam.com/");
}
