## Retomar la conversación

Hasta ahora cada ejecución abre una sesión nueva: el modelo ve el evento, la memoria y nada más. Funciona para un webhook aislado, pero no para una conversación: si la persona pregunta «¿Ana ya mandó la factura?» y una hora después escribe «avísame cuando la mande», el segundo mensaje solo tiene sentido con el primero.

El artículo distingue dos casos: los eventos que **continúan un trabajo anterior** retoman su sesión, y los demás empiezan una nueva. Retomar significa restaurar la transcripción guardada (mensajes `user`, respuestas del asistente, llamadas y resultados) y agregar al final el mensaje nuevo.

Una sesión no puede crecer para siempre: cada mensaje viaja en todas las peticiones siguientes. Cuando es demasiado larga hay dos salidas, compactarla o empezar otra, y las dos pierden detalle. Por eso lo que debe durar va en la memoria, no en la transcripción. Aquí eliges la salida simple: empezar otra sesión.

## El contrato

### Hilos

- `butler ingest SOURCE ID --thread KEY` registra el evento en el hilo `KEY` (mismas reglas de identificador que `SOURCE`). La opción solo puede ir al final; sin valor, con otra opción o con argumentos de más es el error de uso de siempre.
- `butler inbox` agrega ` thread=<KEY>` después del `ID` de origen de un evento con hilo: `e1 pending chat m1 thread=invoice`, antes de ` failures=` si lo hay.
- La clave del lote es el hilo cuando el evento tiene uno y el origen cuando no. Un hilo y un origen nunca se mezclan, aunque se llamen igual: `chat m1 --thread chat` y `chat m2` van en lotes distintos.

### Sesiones de un hilo

- La sesión de un hilo es la última sesión que se abrió para ese hilo.
- Un lote de un hilo **retoma** esa sesión: la línea de la ejecución muestra su número (`run s1 e2: ...`) y la petición lleva el `system` recién armado, la transcripción guardada completa y, al final, el mensaje `user` nuevo.
- Si la transcripción guardada ya tiene `BUTLER_MAX_SESSION_MESSAGES` mensajes o más (sin contar el `system`; por omisión `40`), el lote abre una sesión nueva, que pasa a ser la del hilo.
- Los eventos sin hilo, los `timer` y los `schedule` siempre abren una sesión nueva.
- La transcripción se guarda **al confirmar**, como los mensajes. Una ejecución fallida o interrumpida no cambia la transcripción de la sesión que retomó: la siguiente ejecución la retoma tal como estaba.
- La sesión nueva de un hilo queda registrada como la del hilo desde que se reserva su número: si esa primera ejecución falla, la siguiente del hilo retoma esa misma sesión, todavía vacía.
- El prompt de sistema nunca se guarda: se arma de nuevo en cada ejecución, con la hora y la memoria del momento.
- `BUTLER_MAX_SESSION_MESSAGES` se valida como `BUTLER_MAX_STEPS`: `error: BUTLER_MAX_SESSION_MESSAGES must be a positive integer` y código 2.

## Ejemplo

```sh
printf 'Did Ana send the invoice?' | butler ingest chat m1 --thread invoice
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Not yet.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
printf 'Tell me when she does.' | butler ingest chat m2 --thread invoice
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
BUTLER_NOW=2026-11-14T09:30:00Z butler work
model-requests messages 3
```

Salida esperada:

```text
queued e1
run s1 e1: sent m1
queued e2
run s1 e2: nothing to send
request 3: 6 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nDid Ana send the invoice?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Not yet.\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Message m1 queued"}
  {"role":"assistant","content":"Done."}
  {"role":"user","content":"[e2] chat m2 at 2026-11-14T09:00:00Z\nTell me when she does."}
```

La segunda ejecución retomó `s1`: la transcripción guardada tiene 4 mensajes y el nuevo `user` es el quinto, después del `system`.

## Pistas de implementación

- Guarda en cada sesión su hilo (o ninguno) y su transcripción. Para encontrar la sesión de un hilo basta buscar la de mayor número con ese hilo.
- Al retomar, trabaja sobre una copia de la transcripción y escríbela solo al confirmar.
- El mensaje del asistente se guarda tal como llegó del modelo; al restaurarlo, el modelo recibe exactamente lo que respondió.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/session.sh` y ejecuta `sh harness/run.sh < /tmp/session.sh`. Antepón `BUTLER_MAX_SESSION_MESSAGES=4` al segundo `butler work` y comprueba que abre `s2`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `resumes-the-thread-session` muestra `run s2`: busca la sesión del hilo antes de reservar una nueva.
- `resumes-the-thread-session` muestra 3 mensajes: restaura la transcripción completa, incluida la respuesta final.
- `threads-batch-separately` junta `e3` con un hilo: los eventos sin hilo se agrupan por origen.
- `budget-starts-a-new-session` retoma `s1` en la segunda ejecución: compara con «igual o mayor».
- `failed-run-keeps-the-transcript` muestra los mensajes de la ejecución fallida: guarda la transcripción solo al confirmar.
- `rebuilds-the-system-prompt` muestra la hora vieja: no guardes el `system` en la transcripción.

## Criterios de aceptación

- `--thread` guarda el hilo del evento y lo muestra en la bandeja.
- Un evento del mismo hilo retoma la transcripción de su sesión.
- Cada hilo forma su propio lote, separado de los eventos sin hilo.
- Los eventos sin hilo siempre empiezan una sesión nueva.
- Al llegar a `BUTLER_MAX_SESSION_MESSAGES` el hilo empieza otra sesión.
- Una ejecución fallida no cambia la transcripción guardada.
- Al retomar una sesión el prompt de sistema se arma de nuevo.
- Rechaza `--thread` sin valor o con un identificador no válido.
- Rechaza un `BUTLER_MAX_SESSION_MESSAGES` no válido con código 2.
