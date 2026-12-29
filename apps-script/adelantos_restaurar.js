/* ═══ RESTAURACIÓN DE ADELANTOS DEL 1-NOV-2026 (una sola vez; ya corrió) ═══════════════════════════════════════════════
   Fue un arreglo de una sola vez sobre la clave «adelantos» de Config (el error que lo hizo necesario se arregló en #37).
   Corrió sola desde getConfig y dejó su marca en la propiedad ADELANTOS_RESTAURADOS_20261101. Lo que restauró vive en la
   hoja: cada adelanto restaurado lleva su «restaurado», y la copia de ese guardado está en Config_historial. La lista con
   que se hizo ya no se guarda en el código.
   Lo que queda aquí solo mira la marca y nunca escribe:
     · Con la marca puesta, no hace nada.
     · Si la marca faltara, NO toca la hoja ni pone la marca: lo deja dicho en el registro, para que se restaure a mano
       con Config_historial. Así nada queda dado por hecho sin estarlo.
   getConfig la sigue llamando igual; a mano, adelantosRestaurar() solo dice cómo está. */

var ADV_RESTAURAR_PROP_ = 'ADELANTOS_RESTAURADOS_20261101';

function adelantosRestaurar() { var r = adelantosRestaurar_(true); Logger.log(JSON.stringify(r, null, 2)); return r; }
function adelantosRestaurar_(aMano) {
  var marca = PropertiesService.getScriptProperties().getProperty(ADV_RESTAURAR_PROP_);
  if (marca) return { ok: true, ya: true };
  var falta = 'Falta restaurar los adelantos a mano: no está la marca ' + ADV_RESTAURAR_PROP_ + ' y este código ya no trae la lista. No se tocó la hoja ni se puso la marca.';
  console.error('adelantosRestaurar_: ' + falta);
  return { ok: false, falta: true, error: falta };
}
