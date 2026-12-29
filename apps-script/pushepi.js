/* ═══ AVISOS PUSH DE EPI (Epi como Oscar, paso 1 · T1; 23-dic-2026) ══════════════════════════════════════════
   El técnico instala Epi en la pantalla de inicio, activa los avisos y su teléfono queda en OneSignal con un alias que
   calcula el servidor (pushEpiAlias_: nunca su correo ni su número de ficha) y que solo se le entrega a él. Desde aquí se
   le manda un aviso a uno o varios técnicos. Quién puede pedir qué: mantAccion_ (mantoferta.js).

   · Apagado hasta que estén las dos llaves en las Propiedades del script: ONESIGNAL_EPI_APP_ID y ONESIGNAL_EPI_KEY
     (una app de OneSignal propia para epi.spacioam.com). Sin ellas, pushEpi_ no manda nada y responde «sin_llaves».
   · Apps Script no puede firmar Web Push propio (VAPID pide ES256): por eso OneSignal, como el Hub.
   · Nada sale por WhatsApp a los técnicos en este paso.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var PUSH_EPI_PREFIJO_ = "epi_";
var PUSH_EPI_AVISOS_PROP_ = "EPI_AVISOS";

function pushEpiLlaves_() {
  var p = PropertiesService.getScriptProperties();
  return { app: p.getProperty("ONESIGNAL_EPI_APP_ID") || "", key: p.getProperty("ONESIGNAL_EPI_KEY") || "" };
}

/* El alias de una ficha en OneSignal: «epi_» y su firma con la llave. Cambia si cambia la llave (la app vuelve a entrar sola). */
function pushEpiAlias_(vendorId, llave) {
  var id = String(vendorId == null ? "" : vendorId); if (!id || !llave) return "";
  return PUSH_EPI_PREFIJO_ + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature("epi-aviso|" + id, llave)).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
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
  var aliases = (vendorIds || []).map(function (id) { return pushEpiAlias_(id, ll.key); }).filter(Boolean);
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

/* Lo que necesita el teléfono de ese técnico: el id público de la app de OneSignal (no es secreto) y su alias. Sin llaves,
   vacío: la app no muestra «Activa los avisos». */
function pushEpiConfig_(vendorId) {
  var ll = pushEpiLlaves_(), hay = !!(ll.app && ll.key);
  return { appId: hay ? ll.app : "", alias: hay ? pushEpiAlias_(vendorId, ll.key) : "" };
}

/* Quién tiene los avisos activos, para Ajustes › Equipo. { <vendorId>: { estado, fecha } } */
function pushEpiAvisosLeer_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(PUSH_EPI_AVISOS_PROP_) || "{}") || {}; } catch (e) { return {}; }
}
function pushEpiRegistrar_(vendorId, estado) {
  var ll = pushEpiLlaves_(); if (!ll.app || !ll.key) return { ok: false, error: "sin_llaves" };
  var id = String(vendorId), e = ["activo", "bloqueado", "instalar", "no"].indexOf(estado) >= 0 ? estado : "no";
  var lock = LockService.getScriptLock(); try { lock.waitLock(10000); } catch (x) { return { ok: false, error: "ocupado" }; }
  try {
    var m = pushEpiAvisosLeer_();
    m[id] = { estado: e, fecha: Utilities.formatDate(new Date(), "GMT-6", "yyyy-MM-dd HH:mm") };
    PropertiesService.getScriptProperties().setProperty(PUSH_EPI_AVISOS_PROP_, JSON.stringify(m));
    return { ok: true };
  } finally { try { lock.releaseLock(); } catch (x2) { } }
}

/* El aviso de prueba, a un técnico de mantenimiento: un texto fijo, como mucho uno por minuto a cada uno. */
function pushEpiPrueba_(v) {
  if (!v) return { ok: false, error: "tecnico" };
  var ll = pushEpiLlaves_(); if (!ll.app || !ll.key) return { ok: false, error: "sin_llaves" };
  var c = CacheService.getScriptCache(), k = "pushprueba_" + String(v.id).slice(0, 100);
  if (c.get(k)) return { ok: false, error: "espera_un_minuto" };
  c.put(k, "1", 60);
  return pushEpi_([v.id], "Prueba de Epi", "Tus avisos de Epi ya llegan. Aquí te van a llegar los trabajos.", "https://epi.spacioam.com/");
}
