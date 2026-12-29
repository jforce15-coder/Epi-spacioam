# Tareas: Epi como Oscar · paso 1

Una sola rama (`claude/admiring-cannon-op45nn` en Epi-spacioam) y un PR. Un subagente por ticket, con contexto limpio y su prompt.

- [x] T0 [H2] El seguimiento de un daño se guarda (apps-script/seguimiento.js: columna 30 «seguimiento», SEG_LLAVES_,
  segCambios_ y segVe_; .github/seguimiento-reporte.js y su paso en revisar-apps-script.yml) · prueba: node .github/seguimiento-reporte.js . ·
  Cómo probarlo: 1. Marca un daño «En proceso» en el panel de daños. Debería quedar así. 2. Recarga Epi. Debería seguir «En proceso».
- [x] T1 [H1] Instalar y permitir avisos, con push de prueba (manifest.json y metas, ya en la rama; pantalla
  «Instala Epi y activa los avisos» según la opción elegida; OneSignal Web SDK en push/onesignal/; apps-script/pushepi.js con
  pushEpi_(vendorIds, titulo, cuerpo, url) y la acción pushPrueba; Ajustes › Equipo: columna «Avisos» y botón «Mandar prueba») ·
  prueba: .github/mant-oferta.js con dobles de UrlFetchApp ·
  Cómo probarlo: 1. Abre epi.spacioam.com en Safari del iPhone. Debería pedir «Instala Epi». 2. Agrégala a inicio y ábrela. Debería pedir «Activa los avisos». 3. Acepta. Debería salir «Avisos activos». 4. En Ajustes › Equipo toca «Mandar prueba» con el teléfono bloqueado. Debería llegar en menos de 1 min.
- [x] T2 [H2] Tentativas automáticas en la primera salida (apps-script: mantSalidas_ en el motor de las 6 pm
  cronProgramar18, junto a redsalidas.js; schedules con tipo «Mantenimiento», origen «auto», estado «oferta», danoIds[]) ·
  prueba: .github/mant-oferta.js con dobles (salida en 2 días, sin salida, daño de 40 días, dos daños del mismo apto) ·
  Cómo probarlo: 1. Crea un daño de prueba en un apartamento con salida mañana. Debería aparecer a las 6 pm como trabajo de mañana 11:00-15:00. 2. Crea otro en el mismo apartamento. Debería sumarse al mismo trabajo.
- [x] T3 [H3] Oferta con reloj (app.jsx: OfertaTrabajo en VendorApp; apps-script: ofertaResponder {id, decision: toma|nopuedo, fecha?};
  avisos con pushEpi_; vencimiento en el activador de cada 5 min) · prueba: .github/mant-oferta.js (toma, no puedo con otra salida, vence y pasa al siguiente) ·
  Cómo probarlo: 1. Ofrece un trabajo de ejemplo al técnico de prueba. Debería llegarle «Tienes un trabajo». 2. Toca «Quiero tomarlo». Debería verlo en su ruta. 3. Repite con «No puedo». Debería ver las otras salidas, la más pronto primero.
- [~] T4 (servidor y botón «Urgente» en el daño; falta probarlo con dos técnicos) [H4] Urgentes para todos (app.jsx: interruptor «Urgente» en el panel de daños; apps-script: oferta a todos, gana el primero con LockService) ·
  prueba: dobles de dos técnicos que toman a la vez · Cómo probarlo: 1. Marca urgente un trabajo. Debería llegarles a los dos. 2. El primero lo toma. Debería ver el segundo «Ya lo tomó otro».
- [x] T5 [H5] Detalle del trabajo (app.jsx: DetalleTrabajo dentro de la oferta: edificio, zona, 11:00-15:00, daños con fotos en grande, mapa por dirección) ·
  Cómo probarlo: 1. Abre una oferta de ejemplo. Debería mostrar edificio, zona y horario. 2. Toca una foto. Debería verse grande.
- [~] T6 (especialidad en Equipo y el trabajo espera sin proveedor; falta el aviso insistente a Juan) [H6] Proveedor especializado y aviso insistente a Juan (apps-script: especialidadDe_(texto) aire|refrigeradora|lavadora;
  vendors.especialidad; si falta, aviso al Hub una vez al día por el puente de Epi al Hub, nunca a terceros) ·
  Cómo probarlo: 1. Crea un daño «la lavadora no centrifuga». Debería no ofrecerse a los técnicos generales. 2. Sin proveedor especializado. Debería llegarle a Juan «Falta el proveedor de lavadoras».

Quién recibe trabajos (29-dic-2026): las fichas internas de la categoría mantenimiento y las que tienen la marca `recibeOfertas`
(Configuración › Equipo › Trabajos). Un proveedor externo siempre necesita la marca.

## Prompts para los subagentes (JSON)

```json
{"T1":{"rol":"Constructor de Epi (repo Epi-spacioam, rama claude/admiring-cannon-op45nn)","tarea":"Instalar Epi y activar avisos push con OneSignal, con un aviso de prueba que llegue de verdad","contexto":"spec.md H1, R-02, R-03; manifest ya en la rama; el Hub manda push web con OneSignal en apps-script/Código.js 2926-3000 y OneSignalSDKWorker.js; la opción visual elegida por Juan en el banco (A, B o C)","pasos":["push/onesignal/OneSignalSDKWorker.js: el de los avisos, sin tocar sw.js","pantalla Instala Epi y Activa los avisos según la opción elegida; en iPhone solo pide permiso dentro de la app instalada y tras un toque","login de OneSignal con el alias que da el servidor (nunca el correo ni el número de ficha)","apps-script/pushepi.js: pushEpi_ y acción pushPrueba (solo admin); llaves ONESIGNAL_EPI_APP_ID y ONESIGNAL_EPI_KEY en Propiedades del script","Ajustes › Equipo: quién tiene avisos activos y Mandar prueba","check con dobles .github/mant-oferta.js"],"restricciones":["no mandar nada a los técnicos sin el sí de Juan para ese texto","sin llaves en el repo","no cambiar el login"],"formato_de_respuesta":"archivos tocados, salida del check, capturas a 390 px"},
 "T2":{"rol":"Constructor de Epi","tarea":"Tentativas automáticas de mantenimiento en la primera salida","contexto":"spec.md H2, R-04, R-10; ProgramarMantenimiento en app.jsx arma el schedule; cronProgramar18 y redsalidas.js","pasos":["mantSalidas_: daños abiertos de los últimos 30 días sin trabajo, agrupados por apartamento","primera salida en 7 días, 11:00-15:00, tipo Mantenimiento, origen auto, estado oferta, danoIds","sin salida → lista Sin salida; especializados → T6","check con dobles .github/mant-oferta.js"],"restricciones":["no tocar las limpiezas","idempotente: correr dos veces no duplica"],"formato_de_respuesta":"archivos, check, ejemplo de schedule generado"},
 "T3":{"rol":"Constructor de Epi","tarea":"Oferta con reloj: Quiero tomarlo, No puedo y otro día","contexto":"spec.md H3, R-05 a R-08; opción visual elegida en el banco","pasos":["OfertaTrabajo en VendorApp, abre desde el push (url ?oferta=id)","ofertaResponder en Apps Script con LockService","vencimiento: activador de 5 min pasa al siguiente y avisa al admin si nadie toma","check .github/mant-oferta.js"],"restricciones":["reloj del servidor, no del teléfono","una oferta viva por técnico a la vez"],"formato_de_respuesta":"archivos, check, capturas 390 px"},
 "T4":{"rol":"Constructor de Epi","tarea":"Urgentes para todos","contexto":"spec.md H4; T3 hecho","pasos":["interruptor Urgente en el panel de daños (solo admin)","oferta a todos con reloj de 10 min; el primero gana (LockService)","los demás ven Ya lo tomó otro"],"restricciones":["sin WhatsApp"],"formato_de_respuesta":"archivos, check"},
 "T5":{"rol":"Constructor de Epi","tarea":"Detalle del trabajo dentro de la oferta","contexto":"spec.md H5; propParts da zona, edificio y unidad; fotos en danios[] del reporte (getReport)","pasos":["DetalleTrabajo: edificio, zona, 11:00-15:00, daños, fotos en grande","sin código de acceso hasta que lo tome"],"restricciones":["no mostrar datos del huésped"],"formato_de_respuesta":"capturas 390 px"},
 "T6":{"rol":"Constructor de Epi","tarea":"Proveedor especializado y aviso insistente a Juan","contexto":"spec.md H6, R-09; hoy no hay proveedor de aires, refrigeradoras ni lavadoras","pasos":["especialidadDe_(texto) con palabras clave","vendors.especialidad en el alta de proveedor","si falta, aviso a Juan una vez al día hasta registrarlo"],"restricciones":["nunca escribir al proveedor sin el sí de Juan","sin teléfonos en el repo"],"formato_de_respuesta":"archivos, check"}}
```
