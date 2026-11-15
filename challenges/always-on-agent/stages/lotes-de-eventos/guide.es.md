## Varios mensajes, una respuesta

La gente no escribe un mensaje perfecto: escribe tres seguidos. «¿Qué tengo hoy?», «¿y mañana?», «olvida lo de mañana». Si el worker atiende cada uno por separado, el agente contesta tres veces, la segunda respuesta ya es vieja cuando llega y gastas tres veces los tokens del prompt.

La solución es atender en **lotes**: cuando arranca una ejecución, toma todos los eventos pendientes que pertenecen a la misma conversación y los envía juntos en un solo mensaje `user`. El modelo ve la conversación completa y contesta una vez.

## El contrato del lote

- La **clave** de un evento es su origen (`SOURCE`). En la etapa _Sesiones_ podrás agrupar por hilo con `--thread`.
- Para cada ejecución, el worker busca el evento pendiente más antiguo (el de menor número). El lote es ese evento más **todos los pendientes con su misma clave**, en orden de número.
- El mensaje `user` contiene cada evento del lote con el formato de la etapa anterior, separados por una línea vacía:

  ```text
  [e1] chat m1 at 2026-11-14T08:59:30Z
  Line one
  line two

  [e2] chat m2 at 2026-11-14T08:59:58Z
  Second message
  ```

- La línea de la ejecución lista los ids del lote separados por comas: `run s1 e1,e2,e3: sent m1`.
- Todos los eventos del lote comparten el destino de la ejecución: si termina bien, todos quedan `done`; si llega al límite de pasos, todos quedan `failed`.
- Después del lote, el worker vuelve a buscar el pendiente más antiguo, hasta que no quede ninguno de los que había al arrancar.

Por ejemplo, con `chat m1`, `github 7` y `chat m2` pendientes (`e1`, `e2`, `e3`), la primera ejecución atiende `e1,e3` (los dos de `chat`) y la segunda, `e2`.

## Ejemplo

```sh
printf 'What do I have today?' | butler ingest chat m1
printf 'And tomorrow?' | butler ingest chat m2
printf 'Never mind tomorrow.' | butler ingest chat m3
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Today: dentist at 17:00.\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
butler work
butler outbox
model-requests messages 1
```

Salida esperada:

```text
queued e1
queued e2
queued e3
run s1 e1,e2,e3: sent m1
m1 pending "Today: dentist at 17:00."
request 1: 2 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nWhat do I have today?\n\n[e2] chat m2 at 2026-11-14T09:00:00Z\nAnd tomorrow?\n\n[e3] chat m3 at 2026-11-14T09:00:00Z\nNever mind tomorrow."}
```

## Pistas de implementación

- Calcula el lote en el momento de empezar la ejecución, a partir de los eventos pendientes de ese momento.
- Une los bloques con `"\n\n"`, no los termines con salto de línea: cada bloque ya trae el cuerpo tal cual llegó.
- Si guardas un evento por archivo, marcar el lote como `running` es reescribir esos archivos; no toques los demás.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/batch.sh` y ejecuta `sh harness/run.sh < /tmp/batch.sh`. Agrega un `printf 'Build failed' | butler ingest github 7` entre los mensajes de chat y comprueba que el worker hace dos ejecuciones. Después ejecuta `shipcode test`.

## Si una prueba falla

- `batches-pending-messages` muestra tres ejecuciones: no estás agrupando por origen.
- `separates-sources` muestra `e1,e2,e3` juntos: agrupa solo los eventos con la misma clave.
- `separates-sources` empieza por `e2`: el lote parte del pendiente más antiguo.
- `renders-every-event` falla en el salto entre bloques: sepáralos con una línea vacía, sin salto final.
- `failed-batch-fails-every-event` deja un evento en `running`: aplica el resultado a todos los eventos del lote.

## Criterios de aceptación

- Junta los mensajes pendientes de un origen en una sola ejecución.
- Muestra cada evento con su id, origen, hora de llegada y cuerpo.
- Atiende cada origen en su propia ejecución, empezando por el evento más antiguo.
- Un lote produce una sola respuesta y dos peticiones al modelo.
- No vuelve a enviar eventos ya atendidos en ejecuciones siguientes.
- Si el lote llega al límite de pasos, todos sus eventos fallan.
