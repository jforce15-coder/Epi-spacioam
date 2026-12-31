# Spec: la app del equipo de limpieza y la salida real

## Problema
Juan (31-dic-2026), sobre un video de un hotel que ve en vivo qué cuarto ya quedó libre: «Quiero implementar esto en
Spacio AM… saber exactamente cuándo el huésped ya salió. Me gustaría que le diéramos esa notificación al equipo de
limpieza… quiero que Epi se convierta en una app, así como los de mantenimiento… tipo Uber… les van a aparecer las
limpiezas, su ruta del día, y datos y reportes como esto… muy intuitivo, muy sencillo… con opciones muy claras». Y: «No va
a ser idéntico, no va a ser perfecto, pero me gusta el concepto». La cerradura no nos dice hoy quién salió.

Hoy el equipo ve una hora fija (11:00 a 15:00). Si el huésped sale a las 8:00, nadie se entera y el apartamento espera vacío.

## Lo que ya hay (no se rehace)
- Alma reconoce el mensaje de un huésped que ya salió (Hub, `despedida_`), pero no se lo cuenta a Epi.
- La ruta del día, el formulario con fotos, el reporte de daños y «Necesito un código» viven en Epi.
- Los avisos push y la oferta con reloj de mantenimiento ya están construidos y apagados (`pushepi.js`, `mantoferta.js`): les
  faltan las dos llaves de OneSignal de Epi.

## Solución: la «salida real» de cada apartamento
Un dato por salida del día: qué se sabe, quién lo dijo y a qué hora. Gana la señal más fuerte; nunca se borra lo que dijo una persona.

| Señal | Estado | Texto |
|---|---|---|
| El huésped escribe que ya salió, el día de su salida | Ya salió | «El huésped escribió que ya salió: toca antes de entrar» |
| Recepción toca «Ya salió» o se lo escribe a Alma | Ya salió | «Lo avisó recepción» |
| La limpieza llega y confirma que está vacío | Ya salió | «Lo confirmó el equipo» |
| Pasa su hora de salida sin otra señal | Debió salir | «Ya pasó la hora de salida: toca antes de entrar» |
| La limpieza dice «Todavía hay alguien» | Hay huésped | le gana a la hora y al mensaje |

«Debió salir» nunca se muestra como «Ya salió»: es una suposición. Con salida tarde aprobada, cuenta la hora aprobada.

## Historias de usuario
1. Como persona de limpieza, me entero cuando un apartamento de mi ruta queda libre, y toco «Voy» o «Más tarde». (P1)
2. Como persona de limpieza, veo qué sigue y un solo botón grande por paso: Voy · Llegué · Limpio · Foto. (P1)
3. Como recepción, toco «Ya salió» cuando me entregan el apartamento, sin instalar nada ni aprender Epi. (P1)
4. Como recepción, anoto que el huésped dejó maletas, y el equipo lo ve. (P2)
5. Como persona de limpieza, si en mi foto falta algo, lo sé antes de irme. (P2)
6. Como persona de limpieza, veo mi semana: cuántas limpiezas y a qué hora quedan libres. (P2)
7. Como administrador, veo todos los apartamentos de hoy con su color y su palabra. (P2)

## Rebanadas
- **T1 · Salida real (servidor):** guardar y resolver la señal; Alma avisa a Epi cuando el huésped escribe; la hora de salida
  de respaldo. Apagado hasta el sí de Juan.
- **T2 · Pantalla de hoy:** la que Juan elija (A · B · C), dentro de Epi y solo para limpieza.
- **T3 · Aviso push:** «El 303 ya está libre» solo si lo dijo recepción o el equipo; si solo lo escribió el huésped, «toca antes de entrar». Con «Voy» y «Más tarde». Necesita las llaves.
- **T4 · Recepción:** página de un botón por edificio, y Alma entiende el mensaje de recepción.
- **T5 · Foto que revisa y Mi semana.**
- **T6 · App de tienda:** la misma Epi en su propia app, junto con mantenimiento.

## Requisitos
- **R-01**: el color nunca va solo: siempre con su palabra y su figura.
- **R-02**: ningún nombre, teléfono, mensaje ni código del huésped sale hacia limpieza ni recepción: solo el apartamento, el estado y la hora.
- **R-03**: recepción ve solo su edificio y solo las salidas de hoy.
- **R-04**: «Más tarde» o dejar pasar el reloj no castiga ni quita la limpieza; la ruta asignada no cambia sola (en pantalla, la de ahora va primero).
- **R-05**: un aviso por apartamento, solo a quien tiene esa limpieza y solo en su horario.
- **R-06**: si el huésped «ya salió» pero sigue escribiendo que está adentro, vuelve a «Hay huésped» y se avisa.
- **R-07**: nada nuevo se le escribe al huésped sin el sí de Juan al texto.

## Éxito medible
- **E-01**: en dos semanas, 6 de cada 10 salidas con hora real (huésped, recepción o equipo) y no con la supuesta.
- **E-02**: ninguna persona del equipo entra con un huésped adentro por un aviso equivocado.
- **E-03**: la limpieza empieza, en promedio, 45 minutos antes que hoy en los apartamentos con salida temprana.

## Cómo quedó T1
- Antes de su hora, sin señal: «Por salir». Lo que vio el equipo solo lo cambian el equipo o recepción, no un mensaje posterior del huésped.
- La hora de salida: la aprobada por un administrador; si no, la de la reserva si es más tarde; si no, 11:00.
- Epi junta y decide (`apps-script/salidareal.js`); el Hub solo cuenta que el huésped lo escribió. Nadie recibe avisos todavía (T3).
- Un interruptor por repo, apagados: `SALIDA_REAL` en el Hub y `EPI_SALIDA_REAL` en Epi (`ensayo` primero, luego `1`).

## Cómo quedó T2
- Juan eligió C · La ruta. Es el inicio de quien limpia, con el mismo interruptor de T1; apagada, su inicio es el de siempre.
- Un botón grande por momento: Voy para allá · Llegué y está vacío · Terminé de limpiar · Subir las fotos. En la puerta, al
  lado, «Todavía hay alguien». «Listo» solo sale con el formulario guardado.
- «Ahora» es la que ya empezó; si no, la que ya quedó libre, primero donde entra alguien hoy. Se ve arriba
  y las demás van por su hora. Las horas se ven en 12 («1:00 p. m.»).
- Sin señal se ve lo último que se supo, con su hora, y lo que se toca sale solo al volver, con la hora en que se tocó.
- En el teléfono queda solo el día de hoy (apartamento, estado y hora) y se borra al salir.
- `EPI_SALIDA_REAL` acepta `solo:<id de su ficha>`: la ven esa persona y el administrador principal, para empezar con una sola.
  Un id que no existe o inactivo la deja apagada.
- Antes de encenderla para todo el equipo tiene que estar unido #76.
