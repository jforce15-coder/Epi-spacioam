# Spec: Epi como Oscar · paso 1 (mantenimiento en la salida, con aviso tipo Uber)

## Problema
Juan (18-dic-2026): «Quisiera poco a poco empezar a transformar EPI en un Oscar… Tenemos todos los mantenimientos que son
necesarios en la ciudad. Me gustaría que empezáramos a programarlos. Y siempre se van a programar en el checkout… Hoy eso
no le está llegando a las personas de mantenimiento.»

Lo que pasa hoy (hechos, 18-dic-2026):
- Hay daños abiertos desde mayo y ninguno tiene mantenimiento programado.
- El estado de un daño (pendiente · en proceso · resuelto), su urgencia, el mantenimiento programado y los comentarios
  no se guardaban: al recargar todo volvía a «pendiente» (T0 lo arregla).
- Epi avisa solo por correo. No tiene avisos push ni se puede instalar como app.
- Hay un técnico interno y un proveedor externo de mantenimiento general. No hay proveedor de aires, refrigeradoras ni lavadoras.

## Solución
Cada daño se vuelve un **trabajo de mantenimiento** que Epi programa solo en la **primera salida** (checkout) del
apartamento, entre las 11:00 y las 15:00. El técnico recibe un **aviso push** «Tienes un trabajo» y, al abrirlo, una
**oferta con reloj**: Quiero tomarlo · No puedo. Con «No puedo» elige otra salida (la más cercana va primero y marcada).
El administrador puede marcar un trabajo como **urgente**: se ofrece a todos a la vez y lo toma el primero. Dentro de la
oferta se ve el detalle: edificio, zona, horario y fotos del problema. Lo especializado (aires, refrigeradoras, lavadoras)
va directo al proveedor especializado; si no hay uno registrado, Epi se lo pide a Juan con un aviso insistente.
Antes que todo: Epi se instala en la pantalla de inicio y pide permiso para los avisos, y un aviso de prueba llega de verdad.

## Historias de usuario

### H1 · Instalar Epi y activar los avisos (P1)
Como técnico, al abrir Epi en el teléfono me pide agregarla a la pantalla de inicio y, ya instalada, me pide permiso para
avisos; el administrador ve quién ya los tiene activos y le manda un aviso de prueba.
**Por qué esta prioridad:** sin esto nada de lo demás llega (Juan: «primero tenemos que hacer este primer paso de las notificaciones»).
**Prueba sola:** en un iPhone, instalar Epi, activar avisos y recibir el aviso de prueba con el teléfono bloqueado.
**Escenarios:** 1. **Dado** un técnico que abre Epi en Safari, **cuando** entra, **entonces** ve «Instala Epi» con los pasos
(Compartir → Agregar a inicio). 2. **Dado** Epi instalada sin permiso, **cuando** la abre, **entonces** ve «Activa los
avisos» y, al tocar, iOS pregunta. 3. **Dado** el permiso dado, **cuando** el admin toca «Mandar prueba», **entonces** el
aviso llega en menos de 1 minuto con el teléfono bloqueado.

### H2 · Cada daño se programa solo en la primera salida (P1)
Como administrador, no tengo que tocar «Programar mantenimiento»: cada daño abierto queda como tentativa en la primera
salida de su apartamento (máximo 7 días), y los daños del mismo apartamento van juntos en un solo trabajo.
**Por qué esta prioridad:** hoy ningún daño tiene mantenimiento programado.
**Prueba sola:** un daño nuevo en un apartamento con salida pasado mañana aparece como tentativa ese día de 11 a 15.
**Escenarios:** 1. **Dado** un daño nuevo y una salida en 2 días, **cuando** corre la programación, **entonces** hay una
tentativa ese día con el daño enlazado. 2. **Dado** un apartamento sin salida en 7 días, **entonces** el daño queda en
«Sin salida» para que el admin decida.

### H3 · La oferta con reloj: Quiero tomarlo · No puedo · otro día (P1)
Como técnico, recibo «Tienes un trabajo» con la fecha exacta y un reloj; tomo el trabajo o digo «No puedo» y elijo otra
salida del apartamento.
**Por qué esta prioridad:** es el pedido central (Juan: «así como los Ubers, que tienen como temporizador»).
**Prueba sola:** ofrecer un trabajo de ejemplo a un técnico de prueba, tomarlo y verlo en su ruta.
**Escenarios:** 1. **Dado** una oferta, **cuando** toca «Quiero tomarlo», **entonces** queda confirmada en su ruta y el
reloj se va. 2. **Dado** una oferta, **cuando** toca «No puedo», **entonces** ve las otras salidas (máximo 7 días), la más
cercana primero y marcada «La más pronto». 3. **Dado** que el reloj llega a cero, **entonces** la oferta pasa al otro técnico.

### H4 · Urgentes para todos (P2)
Como administrador, marco un trabajo como urgente y les aparece a todos los técnicos a la vez; el primero que lo toma se lo queda.
**Prueba sola:** marcar urgente un trabajo de ejemplo con dos técnicos de prueba; el segundo ve «Ya lo tomó otro».

### H5 · El detalle del trabajo (P2)
Como técnico, dentro de la oferta veo el edificio, la zona, el horario (11:00 a 15:00), los daños y sus fotos, antes de decidir.
**Prueba sola:** abrir una oferta de ejemplo y ver las fotos en grande.

### H6 · Lo especializado va a su proveedor (P3)
Como administrador, un daño de aire acondicionado, refrigeradora o lavadora se ofrece directo al proveedor especializado;
si no hay uno registrado, Juan recibe un aviso insistente hasta registrarlo.
**Prueba sola:** un daño «la lavadora no centrifuga» sin proveedor especializado produce el aviso a Juan, y no se ofrece a los técnicos generales.

## Requisitos
- **R-01**: El estado, la urgencia, el mantenimiento programado y los comentarios de un daño se guardan (T0, hecho en la rama).
- **R-02**: Epi tiene manifest (abre como app desde la pantalla de inicio) y pide instalarla y activar avisos.
- **R-03**: Los avisos llegan al teléfono con Epi cerrada (push web; en iPhone, iOS 16.4 o más y Epi instalada).
- **R-04**: Un trabajo de mantenimiento solo cae en un día de salida del apartamento, de 11:00 a 15:00.
- **R-05**: El reloj de la oferta dura [ACLARAR: 30 min normal · 10 min urgente].
- **R-06**: El orden de ofrecer lo no urgente es [ACLARAR: por carga de la semana; empate → interno].
- **R-07**: Si nadie toma, [ACLARAR: pasa al siguiente; si todos dicen no o se vence, se reofrece para la siguiente salida y el admin recibe «Nadie tomó»].
- **R-08**: «No puedo» solo ofrece salidas dentro de [ACLARAR: 7 días]; la primera va marcada y arriba.
- **R-09**: Lo especializado (aire, refrigeradora, lavadora, secadora) va al proveedor especializado; si falta, aviso insistente a Juan una vez al día hasta registrarlo.
- **R-10**: Los daños de más de [ACLARAR: 30 días] no se programan solos: van a «¿Sigue roto?» para el admin.
- **R-11**: Nada sale por WhatsApp a los técnicos en este paso: push y, de respaldo, el correo que ya existe.

## Éxito medible
- **E-01**: los técnicos de mantenimiento tienen Epi instalada con avisos activos y recibieron el aviso de prueba.
- **E-02**: 7 días después de encender T2, cada daño de los últimos 30 días con salida en 7 días tiene técnico confirmado.
- **E-03**: El 80 % de las ofertas se responde antes de que se acabe el reloj.
- **E-04**: Ningún daño vuelve a «pendiente» al recargar.

## Supuestos
- los técnicos de mantenimiento usan iPhone o Android con el sistema al día (en iPhone, iOS 16.4 o más).
- El horario de mantenimiento es el que ya usa Epi (SCHED.HORA_INI 11:00, HORA_FIN 15:00).
- El aviso push usa OneSignal (como el Hub), con una app de OneSignal propia para epi.spacioam.com.

## Árbol de decisiones
Tinta (decidió Juan, 18-dic-2026):
- Siempre en un día de salida · horario 11:00 a 15:00 · aviso «Se te asignó un trabajo» con reloj · Quiero tomarlo / No puedo ·
  con No puedo elige otro día de salida · empujar a lo más inmediato · urgente lo ve todo el equipo · detalle con edificio,
  zona, horario y fotos · lo especializado a otro proveedor (si falta, aviso insistente a Juan) · pedir instalar y permiso
  de avisos por defecto · primero las notificaciones.

Niebla (recomendación entre corchetes):
1. Cuánto dura el reloj → **[30 min normal, 10 min urgente]**. El trabajo es para días después; 30 s como Uber no da tiempo a quien está trabajando.
2. A quién se ofrece primero lo no urgente → **[al que tenga menos trabajos esa semana; empate → el interno]**. Alternativas: siempre el interno primero; por zona.
3. Si nadie toma → **[pasa al siguiente; si todos dicen no o se vence, se reofrece en la siguiente salida y el admin recibe «Nadie tomó»]**.
4. Plazo máximo para «otro día» → **[7 días]**; si el apartamento no tiene salida en 7 días, decide el admin (bloquear una noche o ir con huésped).
5. Especializados → **[directo al proveedor; mientras no haya uno registrado, el trabajo espera y Juan recibe el aviso una vez al día]**.
6. Daños viejos → **[solo los de los últimos 30 días se programan solos; los demás van a «¿Sigue roto?» con un toque por daño]**.
7. Varios daños del mismo apartamento → **[un solo trabajo con todos los daños]**.
8. Cómo llega el push → **[OneSignal, app nueva para epi.spacioam.com]**: Apps Script no puede firmar Web Push propio (VAPID pide ES256) y el Hub ya usa OneSignal (Código.js 2926-3000). Falta que Juan cree la app y ponga ONESIGNAL_EPI_APP_ID y ONESIGNAL_EPI_KEY en las Propiedades del script de Epi.
9. Cómo se ve la oferta (visual) → **banco A · B · C** (`banco.html`): A · Reloj grande (tipo Uber), B · Tarjeta con barra, C · Aviso compacto.
   Juan eligió **B · Tarjeta con barra**, arriba de la ruta (1-ene-2027). Antes estaba construida la C.

## Rehecho sobre el main del 28-dic-2026 (reemplaza al PR 59)
- **Quién puede qué lo decide el servidor** con la sesión por papel (permisos.js, lecturas.js): una sola entrada, `mantAccion_`.
  El técnico solo ve y responde lo de la ficha de su sesión; las ofertas y «Urgente» son de los administradores; el aviso de prueba, del principal.
- **Un solo interruptor**, `mantEncendido_`: `EPI_MANT_AUTO` = "1" y las dos llaves de OneSignal. Sin eso nada se arma, ofrece ni avisa.
- **La oferta lleva lo mínimo**: lugar, día, hora, el tipo de daño con palabras fijas («Plomería», «Puerta o cerradura»…) y sus fotos. El texto
  completo lo ve en Epi quien ya tiene permiso de ver el reporte.
- **Al tomarla o marcarla urgente se vuelve a mirar**: el daño sigue abierto, sin mantenimiento ni visita, y esa salida existe. Si no,
  la oferta se cancela y lo que quede abierto se arma otra vez en la corrida de las 6 pm.
- **La pantalla manda solo la llave del seguimiento que cambió** (`segSello` y `segSolo`, app.jsx).
- **Leer nunca cambia la hoja**: la columna «seguimiento» y la hoja «Ofertas» nacen al guardar por primera vez.
- **La página apagada queda igual que hoy**: sw.js e index.html no se tocan; el de los avisos vive en `push/onesignal/` y el
  manifiesto (`manifest.json`) entra solo cuando hay llaves.
- **Un mantenimiento no cuenta como limpieza**: la red de salidas y la revisión de las 7 am lo separan (redsalidas.js).
- «Urgente» y «Mandar prueba» piden confirmación en pantalla antes de avisarle a alguien.
