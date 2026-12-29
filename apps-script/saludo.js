/* ═══ SALUDO DE NAVIDAD POR CORREO (24-dic-2026) ═════════════════════════════════════════════════════════════════
   Juan aprobó el póster y los textos para el equipo, los proveedores y los socios. Esta acción manda UN correo a UNA
   persona, desde hola@spacioam.com, con el póster dentro del correo.
     · Solo entra la llave del robot: una sesión de Epi no puede usarla.
     · Vence sola: después del 26-dic-2026 (hora de Guatemala) se niega.
     · Nadie lo recibe dos veces: cada dirección queda anotada (solo su huella) antes de enviar; si el envío falla, se borra.
     · Si hola@ no está disponible, falla: nunca sale desde una cuenta personal. */
var SALUDO_VENCE_ = '2026-12-27T00:00:00-06:00', SALUDO_DE_ = 'hola@spacioam.com';

function saludoNavidad_(p, ahora) {
  if (!esRobot_(p)) throw new Error('Solo el robot.');
  if ((ahora || Date.now()) >= new Date(SALUDO_VENCE_).getTime()) throw new Error('El saludo de Navidad ya terminó.');
  var para = String(p.para || '').trim().toLowerCase(), asunto = String(p.asunto || '').trim(), texto = String(p.texto || '').trim(), img = String(p.imagen || '');
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/.test(para)) throw new Error('Una sola dirección válida.');
  if (!asunto || asunto.length > 80 || /[\r\n]/.test(asunto) || !texto || texto.length > 600) throw new Error('Falta el asunto o el texto.');
  if (img.length < 1000 || img.length > 600000 || img.indexOf('/9j/') !== 0) throw new Error('La imagen debe ser un JPG de menos de 450 KB.');
  if (GmailApp.getAliases().indexOf(SALUDO_DE_) < 0) throw new Error('hola@ no está disponible: no se envió.');
  var props = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock();
  var k = 'NAV26_' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, para).map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('').slice(0, 24);
  lock.waitLock(20000);
  try { if (props.getProperty(k)) return { enviado: false, ya: true }; props.setProperty(k, '1'); } finally { lock.releaseLock(); }
  var esc = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\s*\n\s*/g, ' ');
  var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:0">' +
    '<img src="cid:poster" width="600" alt="' + esc + '" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr></table></body></html>';
  try {
    GmailApp.sendEmail(para, asunto, texto, { htmlBody: html, from: SALUDO_DE_, name: 'Spacio AM', replyTo: SALUDO_DE_,
      inlineImages: { poster: Utilities.newBlob(Utilities.base64Decode(img), 'image/jpeg', 'feliz-navidad.jpg') } });
  } catch (e) { props.deleteProperty(k); throw e; }
  return { enviado: true };
}
