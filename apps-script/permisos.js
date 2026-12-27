/* ═══ QUIÉN GUARDA QUÉ EN LA LISTA DEL EQUIPO ════════════════════════════════════════════════
   La lista del equipo (Config → vendors, vendors_2…, vendors_n) se guarda según el papel de la sesión, no de la pantalla.
   · Administrador principal (Control de usuarios → perm_epi, o su ficha marcada «adminPrincipal») y el robot del Hub:
     la lista entera, igual que siempre.
   · Los demás: solo EPI_CAMPOS_MIOS_ de su propia ficha. Un administrador secundario, además, «avisoDias» de cualquiera
     (Programación › Anticipación del aviso). La pantalla manda la lista completa y de ahí se toma solo eso, puesto sobre
     la lista viva: lo demás no se lee. Por eso la versión vieja de la página sigue funcionando.
   · El correo propio se guarda si el login dice que ya es de esa persona. Nunca antes.
   Entra por aquí lo que llega de internet (route). Los procesos del servidor siguen usando saveConfig.
   Revisión: .github/permisos-equipo.js
   ═════════════════════════════════════════════════════════════════════════════════════════════ */
var EPI_CAMPOS_MIOS_ = ["phone", "foto"];   // más el correo, y el primer ingreso (epiMiFicha_)
var EPI_PARTE_MAX_ = 40000;                 // igual que V_SHARD_MAX de la app
var EPI_CELDA_MAX_ = 49000;                 // una celda aguanta 50.000
var EPI_FOTO_MAX_ = 45000;

function epiCorreo_(x) { return String(x == null ? "" : x).trim().toLowerCase(); }
function epiRol_(ses) { return epiCorreo_(ses && ses.apps && ses.apps.epi); }
function epiFichaKey_(ses) { return "EPI_FICHA_" + String(ses.user_id).replace(/[^A-Za-z0-9_\-]/g, "_").slice(0, 100); }

/* Las fichas de quien trae la sesión: por su correo; si el correo cambió en el login y la lista aún tiene el de antes,
   por su número de usuario (epiRecordarFicha_); y si no, por un correo anterior que sea de una sola ficha. */
function epiMisFichas_(ses, lista) {
  var m = epiCorreo_(ses && ses.email); if (!m) return [];
  var si = lista.filter(function (v) { return epiCorreo_(v.email) === m; });
  if (!si.length && ses.user_id) {
    var nota = PropertiesService.getScriptProperties().getProperty(epiFichaKey_(ses));   // «ficha|correo»: si la ficha ya lleva otro correo, no vale
    if (nota) si = lista.filter(function (v) { return String(v.id) + "|" + epiCorreo_(v.email) === nota; });
  }
  if (!si.length) {
    si = lista.filter(function (v) { return [v.notifEmail].concat(v.prevEmails || []).some(function (e) { return epiCorreo_(e) === m; }); });
    if (si.length > 1) si = [];
  }
  return si.filter(function (v) { return v.active !== false; });
}
/* Al leer la configuración se anota qué ficha es de cada número de usuario. Nunca rompe la lectura. */
function epiRecordarFicha_(ses, cfg) {
  try {
    var m = epiCorreo_(ses && ses.email); if (!m || !ses.user_id || !cfg) return;
    var k = epiFichaKey_(ses), cache = CacheService.getScriptCache(); if (cache.get(k) === m) return;
    var mias = []; Object.keys(cfg).forEach(function (c) { if (EPI_RX_VENDORS_.test(c) && Array.isArray(cfg[c])) mias = mias.concat(cfg[c].filter(function (v) { return v && v.id != null && epiCorreo_(v.email) === m; })); });
    if (mias.length !== 1) return;
    var props = PropertiesService.getScriptProperties(), nota = String(mias[0].id) + "|" + m;
    if (props.getProperty(k) !== nota) props.setProperty(k, nota);
    cache.put(k, m, 21600);
  } catch (e) { console.warn("epiRecordarFicha_: " + e); }
}
function epiEsPrincipal_(ses, lista) {
  return epiRol_(ses) === "admin_principal" || epiMisFichas_(ses, lista).some(function (v) { return v.isAdmin === true && v.adminPrincipal === true; });
}

/* ¿La clave es de la lista del equipo o del PIN? Una parecida pero mal escrita no se guarda. */
function epiClaveDeCuentas_(key) {
  if (!/^(vendors|adminpin)/i.test(String(key).trim())) return false;
  if (typeof key !== "string" || !/^(vendors(_\d+|_n)?|adminpin)$/.test(key)) throw new Error("Esa clave de configuración no existe.");
  return true;
}
/* saveConfig que llega de internet. La sesión ya se comprobó en route (sin ella, epiPideSesion_ respondió antes). */
function saveConfigDe_(p, ses) {
  var opts = { borrar: p.borrar };
  if (!epiClaveDeCuentas_(p.key) || p.key === "adminpin" || esRobot_(p)) return saveConfig(p.key, p.value, opts);
  if (epiEsPrincipal_(ses, epiVendors_())) return saveConfig(p.key, p.value, opts);
  return epiGuardarMio_(p, ses);
}
function epiPideSesion_(p, ses) {
  return p.action === "saveConfig" && !ses && !esRobot_(p) && /^vendors/i.test(String(p.key).trim());
}

function epiGuardarMio_(p, ses) {
  var llega = p.value;
  if (typeof llega === "string") { try { llega = JSON.parse(llega); } catch (e) { llega = null; } }
  if (p.key === "vendors_n" || !Array.isArray(llega) || !llega.length) return { saved: true, soloMio: true };   // el tamaño de la lista no lo pone esta persona
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName("Config");
  if (epiHayClavesEnConfig_(sh.getDataRange().getValues())) epiMoverClaves_();   // antes del candado: esta función toma el suyo
  var antes = epiVendors_(), mias = epiMisFichas_(ses, antes), nuevos = {}, correos = {};
  if (!mias.length) throw new Error("Tu usuario no está en la lista del equipo. Pídele al administrador principal que lo revise. No se guardó nada.");
  llega.forEach(function (v) { if (v && typeof v === "object" && v.id != null) nuevos[String(v.id)] = v; });
  /* Lo que pide internet va antes del candado: con el candado puesto, nadie más puede guardar. */
  mias.forEach(function (v) {
    var n = nuevos[String(v.id)], e = n ? epiCorreo_(n.email) : ""; if (!e || e === epiCorreo_(v.email)) return;
    correos[String(v.id)] = epiCorreoConfirmado_(e, ses, p.session);
  });
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var data = sh.getDataRange().getValues(), partes = epiPartes_(data), lista = [], falta = "", cambio = false;
    if (epiHayClavesEnConfig_(data)) throw new Error("La hoja está ocupada; intenta guardar de nuevo en unos segundos.");
    partes.forEach(function (x) { lista = lista.concat(x.lista || []); });
    var ids = {}; epiMisFichas_(ses, lista).forEach(function (v) { ids[String(v.id)] = 1; });
    partes.forEach(function (x) {
      (x.lista || []).forEach(function (v, i) {
        var n = v && nuevos[String(v.id)]; if (!n) return;
        var r = v;
        if (ids[String(v.id)]) { var m = epiMiFicha_(v, n, correos[String(v.id)], lista); r = m.ficha; falta = falta || m.falta; }
        if (epiRol_(ses) === "admin_secundario" || epiMiAdmin_(ids, lista)) r = epiConAviso_(r, n);
        if (JSON.stringify(r) !== JSON.stringify(v)) { x.lista[i] = r; x.toca = cambio = true; }
      });
    });
    if (cambio) epiEscribirPartes_(sh, partes);
  } finally { lock.releaseLock(); }
  if (falta) throw new Error(falta);
  return { saved: true, soloMio: true };
}
function epiMiAdmin_(ids, lista) { return lista.some(function (v) { return v && ids[String(v.id)] && v.isAdmin === true; }); }
function epiConAviso_(v, n) {
  var d = parseInt(n.avisoDias, 10);
  return (d === 1 || d === 3) && d !== parseInt(v.avisoDias, 10) ? Object.assign({}, v, { avisoDias: d }) : v;
}
/* La ficha viva con lo que su dueño puede cambiar. confirmado: true, false o null (el login no contestó). */
function epiMiFicha_(v, n, confirmado, lista) {
  var o = Object.assign({}, v), falta = "";
  EPI_CAMPOS_MIOS_.forEach(function (k) {
    if (typeof n[k] !== "string" || n[k] === v[k]) return;
    if (k === "phone" ? n[k].length <= 40 : n[k] === "" || (n[k].length <= EPI_FOTO_MAX_ && /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+|https:\/\/[^\s"'<>]+)$/.test(n[k]))) o[k] = n[k];
    else falta = k === "phone" ? "El teléfono es demasiado largo. No se guardó." : "La foto pesa demasiado. Prueba con otra.";
  });
  var e = epiCorreo_(n.email), viejo = String(v.email || "");
  if (e && e !== epiCorreo_(viejo)) {
    var previos = (v.prevEmails || []).map(epiCorreo_);
    if (lista.some(function (x) { return x && x.id !== v.id && epiCorreo_(x.email) === e; })) falta = "Ese correo ya está en uso por otro usuario.";
    else if (confirmado) {
      o.email = String(n.email).trim();
      o.prevEmails = (v.prevEmails || []).concat(viejo && previos.indexOf(epiCorreo_(viejo)) < 0 ? [viejo] : []);
    } else if (previos.indexOf(e) < 0)   // uno anterior es una pantalla abierta desde antes, no un cambio
      falta = confirmado === null ? "El login no contestó y tu correo no se cambió. Intenta de nuevo en un momento." : "El correo de acceso lo cambia un administrador. Tu correo sigue igual.";
  }
  /* Primer ingreso: una sola vez, y nunca en la ficha de un administrador. */
  if (n.notifSetupDone === true && !v.notifSetupDone) {
    if (typeof n.password === "string" && n.password.length >= 4 && n.password.length <= 200 && !v.isAdmin)
      PropertiesService.getScriptProperties().setProperty(epiClaveKey_(v), claveHash_(n.password));
    if (o.email) o.notifEmail = o.email;
    var otro = String(v.notifEmail || "");
    if (otro && epiCorreo_(otro) !== epiCorreo_(o.email) && (o.prevEmails || []).map(epiCorreo_).indexOf(epiCorreo_(otro)) < 0) o.prevEmails = (o.prevEmails || []).concat([otro]);
    o.notifSetupDone = true;
  }
  return { ficha: o, falta: falta };
}
/* ¿Ese correo ya es de esta persona en el login? true · false · null si no contestó. */
function epiCorreoConfirmado_(correo, ses, session) {
  if (correo === epiCorreo_(ses.email)) return true;
  if (!ses.user_id) return false;
  try {
    var r = uf_(SES_LOGIN_URL_, { method: "post", contentType: "text/plain;charset=utf-8", muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify({ action: "profile", token: PropertiesService.getScriptProperties().getProperty("LOGIN_TOKEN") || "SpacioAM2026!", session: session, email: correo }) });
    var j = JSON.parse(r.getContentText() || "{}");
    if (j.ok && j.profile) return String(j.profile.user_id || "") === String(ses.user_id) && epiCorreo_(j.profile.email) === correo;
    return j.error === "no_user" || j.error === "forbidden" ? false : null;
  } catch (e) { console.warn("epiCorreoConfirmado_: " + e); return null; }
}
/* La lista viva por partes: { clave, fila, lista }. lista = null si esa celda no se puede leer. */
function epiPartes_(data) {
  var m = {}; data.forEach(function (row, i) { var k = String(row[0] || ""); if (k && !(k in m)) m[k] = { clave: k, fila: i + 1, valor: row[1] }; });
  var n = parseInt(m.vendors_n && m.vendors_n.valor, 10) || 1, out = [];
  for (var i = 1; i <= n; i++) {
    var x = m[i === 1 ? "vendors" : "vendors_" + i] || { clave: i === 1 ? "vendors" : "vendors_" + i, fila: 0, valor: "" }, a = null;
    try { a = JSON.parse(String(x.valor || "")); } catch (e) {}
    out.push({ clave: x.clave, fila: x.fila, lista: Array.isArray(a) ? a : null });
  }
  return out;
}
/* Escribe solo la parte que cambió. Si ya no cabe en su celda, reparte la lista de nuevo como lo hace la app. */
function epiEscribirPartes_(sh, partes) {
  var poner = function (clave, valor) {
    var data = sh.getDataRange().getValues();
    for (var i = 0; i < data.length; i++) if (data[i][0] === clave) { sh.getRange(i + 1, 2).setValue(valor); return; }
    sh.appendRow([clave, valor]);
  };
  var tocan = partes.filter(function (x) { return x.toca; });
  if (tocan.every(function (x) { return JSON.stringify(x.lista).length <= EPI_CELDA_MAX_; })) tocan.forEach(function (x) { poner(x.clave, JSON.stringify(x.lista)); });
  else {
    if (partes.some(function (x) { return !x.lista; })) throw new Error("La lista del equipo no se pudo leer completa. No se guardó nada.");
    var nuevas = [], cur = [];
    partes.forEach(function (x) { x.lista.forEach(function (v) {
      cur.push(v); if (cur.length > 1 && JSON.stringify(cur).length > EPI_PARTE_MAX_) { cur.pop(); nuevas.push(cur); cur = [v]; }
    }); });
    nuevas.push(cur);
    if (nuevas.some(function (l) { return JSON.stringify(l).length > EPI_CELDA_MAX_; })) throw new Error("Eso no cabe en la lista del equipo. No se guardó nada.");
    for (var i = Math.max(nuevas.length, partes.length); i >= 1; i--) poner(i === 1 ? "vendors" : "vendors_" + i, JSON.stringify(nuevas[i - 1] || []));
    poner("vendors_n", String(nuevas.length));
  }
  cacheBump_();
}
