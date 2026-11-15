## La bandeja es la fuente de verdad

Un worker puede morir en cualquier momento: el sistema lo mata por memoria, alguien reinicia la máquina, el proceso recibe un `kill -9` que no se puede atrapar. Cuando pasa, quedan dos rastros: un candado con el PID de un proceso que ya no existe y eventos en estado `running` que nadie va a terminar.

Como la bandeja vive en disco, otro worker puede retomar el trabajo. En esta etapa haces que lo retome sin perder eventos y sin duplicar mensajes, y que también se recupere cuando el que falla es el modelo.

## El contrato de la recuperación

### Candado huérfano

Si el candado existe pero su PID ya no corresponde a un proceso vivo, el worker que lo dejó murió: borra ese candado y toma uno nuevo. Un candado vacío o cuyo contenido no es un PID también cuenta como huérfano. A partir de aquí ya no queda ningún candado que trates como ocupado sin que su dueño esté vivo.

### Eventos interrumpidos

Cuando el worker tiene el candado, cualquier evento en `running` quedó de un worker que murió. Antes de atender nada, para cada uno, en orden de número:

1. Suma 1 a su contador de **fallos**.
2. Si los fallos llegan a `BUTLER_MAX_ATTEMPTS` (por omisión `3`), el evento queda `failed`; si no, vuelve a `pending`.
3. Imprime `recover <id>: <estado> (failures=<n>)`, por ejemplo `recover e1: pending (failures=1)`.

Después el worker sigue como siempre y atiende los pendientes, incluidos los recuperados. Recuperar no cambia el código de salida, aunque un evento quede `failed`: `butler work` termina con 1 solo si una ejecución fracasa o el modelo falla. `BUTLER_MAX_ATTEMPTS` se valida como `BUTLER_MAX_STEPS`: si no es un entero positivo, `error: BUTLER_MAX_ATTEMPTS must be a positive integer` y código 2, antes de tomar el candado.

### Lo que no se confirmó, no pasó

Como en _Una ejecución por evento_ los mensajes se confirman al terminar la ejecución, una ejecución interrumpida no dejó nada en la bandeja de salida. Al reintentarla, el modelo puede volver a llamar a `send_message`, y la persona recibe el mensaje **una sola vez**. Si guardaras cada mensaje en cuanto el modelo lo pide, el reintento lo duplicaría.

El número de sesión de la ejecución interrumpida ya estaba reservado, así que el reintento usa el siguiente: tras una caída en `s1`, verás `run s2 e1: ...`.

### Errores del modelo

Un error del modelo cuenta como un fallo de los eventos del lote, igual que una caída:

| Situación                                                                            | stderr debe contener         |
| ------------------------------------------------------------------------------------ | ---------------------------- |
| Estado HTTP fuera de 200–299 (aunque el cuerpo no sea JSON)                          | `HTTP <estado>`              |
| No se pudo conectar o la conexión se cerró sin respuesta                             | `cannot reach the model API` |
| Cuerpo 2xx que no es JSON, sin `choices`, `choices` vacío, sin `message` o sin texto | `invalid response`           |

Cuando ocurre uno, en cualquier paso de la ejecución:

- No confirmes nada de esa ejecución ni imprimas su línea `run`: stdout no muestra nada de ella.
- Suma 1 a los fallos de cada evento del lote; cada uno queda `failed` si llegó a `BUTLER_MAX_ATTEMPTS` y `pending` si no.
- Escribe el error en stderr, por ejemplo `error: model API returned HTTP 503: Service unavailable`, **detén el worker** sin atender los demás lotes, libera el candado y termina con código 1. Si el proveedor está caído, seguir intentando solo gasta reintentos; el siguiente `butler work` lo intentará de nuevo.

El límite de pasos no es un fallo de este tipo: reintentar una ejecución que da vueltas daría las mismas vueltas. Esa ejecución sigue marcando sus eventos como `failed` sin sumar fallos.

### La bandeja muestra los fallos

`butler inbox` agrega ` failures=<n>` al final de la línea de un evento con al menos un fallo, también cuando terminó bien: `e1 done chat m1 failures=1`.

## Ejemplo

```sh
printf 'Hi' | butler ingest chat m1
model-reply --hold <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"never delivered"}}]}
JSON
butler work > w1.out 2> w1.err &
pid=$!
model-wait 1
kill -9 $pid
wait $pid || true
butler inbox
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Hello again!\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
butler inbox
```

Salida esperada:

```text
queued e1
e1 running chat m1
recover e1: pending (failures=1)
run s2 e1: sent m1
e1 done chat m1 failures=1
```

`model-wait 1` garantiza que el worker ya marcó el evento y está esperando al modelo cuando llega el `kill -9`. El modelo falso detecta que la conexión se cerró y abandona la respuesta retenida, así que la siguiente petición recibe la siguiente respuesta encolada.

## Pistas de implementación

- El orden importa: toma el candado (resolviendo el huérfano), recupera los `running` y solo después empieza a atender.
- Un HTTP 503 de `urllib` llega como `urllib.error.HTTPError`; en TypeScript, `fetch` no lanza ante un 503: revisa `response.ok`. Una conexión cortada lanza en ambos.
- Cuando el modelo falla, no dejes escapar la excepción hasta haber actualizado los eventos: actualízalos, libera el candado y termina.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/crash.sh` y ejecuta `sh harness/run.sh < /tmp/crash.sh`. Para un error del modelo, encola `model-reply 503` con un cuerpo como `{"error":{"code":503,"message":"Service unavailable"}}` y ejecuta `butler work || echo "exit=$?"`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `recovers-after-kill` muestra `inbox busy`: no reconoces el candado de un proceso muerto.
- `recovers-after-kill` no muestra `recover e1`: busca los eventos `running` después de tomar el candado.
- `crashed-run-commits-nothing` muestra `m1` y `m2`: guardaste el mensaje antes de terminar la ejecución.
- `model-error-returns-event` deja el evento en `running`: actualiza los eventos antes de terminar con 1.
- `model-error-stops-the-worker` muestra la petición 2: detén el worker tras el primer error del modelo.
- `step-limit-is-not-retried` muestra `failures=1`: el límite de pasos no cuenta como fallo.

## Criterios de aceptación

- Tras un `kill -9` el siguiente worker recupera el evento y lo atiende.
- Una ejecución interrumpida no deja mensajes ni duplica al reintentar.
- Con `BUTLER_MAX_ATTEMPTS=1` una caída marca el evento como fallido.
- Un HTTP 503 devuelve el evento a pendiente, cuenta el fallo y termina con 1.
- Tras un error del modelo no atiende los demás lotes.
- Tras `BUTLER_MAX_ATTEMPTS` errores el evento queda fallido.
- Una conexión cerrada sin respuesta cuenta como fallo.
- Una respuesta 200 sin `choices` cuenta como fallo.
- Rechaza un `BUTLER_MAX_ATTEMPTS` no válido con código 2.
- El límite de pasos falla el evento sin contarlo como caída.
