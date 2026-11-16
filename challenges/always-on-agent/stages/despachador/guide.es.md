## Entregar resultados, no pasos

Un agente en segundo plano no transmite su razonamiento paso a paso: la persona ve **resultados**. Hasta ahora esos resultados se acumulan en la bandeja de salida. La última pieza es el **despachador**: el proceso que los entrega, igual que el worker atiende la bandeja de entrada.

Una herramienta `send` que llamara directo a un servicio de chat bastaría para un prototipo. La bandeja de salida formal existe para lo que pasa cuando el servicio falla:

- **Reintentos con espera:** si el servicio responde 503, reintentar en el mismo segundo solo empeora las cosas. Se espera cada vez más.
- **Idempotencia:** si la conexión se corta después de que el servicio recibió el mensaje, no sabes si llegó. Reintentas con la misma **clave de idempotencia**, y el servicio descarta el duplicado.
- **Orden:** si el primer mensaje falla y el segundo pasa, la persona los lee al revés. Tras un fallo temporal, el despachador espera.
- **Ritmo:** demasiados mensajes son ruido. El artículo recomienda empezar callado y ganarse la atención: un límite de entregas por hora.

## El contrato de `butler dispatch`

No acepta argumentos. Valida el entorno en este orden:

- `BUTLER_MAX_MESSAGES_PER_HOUR` (por omisión `10`) y `BUTLER_MAX_ATTEMPTS` (por omisión `3`) son enteros positivos; si no, `error: <VARIABLE> must be a positive integer` y código 2.
- `BUTLER_NOW` como siempre.
- `BUTLER_SERVICE_URL` no puede faltar ni estar vacío: `error: BUTLER_SERVICE_URL is not set` y código 2.

Después recorre los mensajes `pending` de la bandeja de salida en orden de número. Para cada uno:

1. Si tiene un reintento programado para después de la hora actual, imprime `waiting <id> until <hora>` y **detente**: los mensajes posteriores esperan para no desordenarse.
2. Si los mensajes entregados en la última hora (con hora de entrega posterior a la hora actual menos 3600 segundos) ya son `BUTLER_MAX_MESSAGES_PER_HOUR`, imprime `paced: <n> messages delivered in the last hour` y detente.
3. Envía `POST {BUTLER_SERVICE_URL}/messages` con `Content-Type: application/json`, la cabecera `Idempotency-Key: <id>` y el cuerpo `{"id": "<id>", "text": "<texto>"}`.
4. Según el resultado:

| Resultado                                          | Qué hace                                                                                                               | Imprime                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 2xx                                                | Estado `delivered`, guarda la hora de entrega y sigue                                                                  | `delivered m1`                                           |
| 429, 5xx, conexión fallida o cerrada sin respuesta | Suma un fallo. Si llegó a `BUTLER_MAX_ATTEMPTS`, queda `failed` y sigue; si no, programa el reintento y **se detiene** | `failed m1 (HTTP 503)` o `retry m1 at <hora> (HTTP 503)` |
| Cualquier otro estado                              | Estado `failed` sin reintento ni fallos y sigue                                                                        | `failed m1 (HTTP 400)`                                   |

La causa es `HTTP <estado>` o `unreachable` si no hubo respuesta. El reintento se programa a la hora actual más `30 · 2^(fallos − 1)` segundos: 30, 60, 120... `butler dispatch` termina con 0 aunque haya fallos de entrega: entregar es su trabajo, no un error de uso. Sin mensajes pendientes no imprime nada.

Las solicitudes de aprobación también son mensajes de la bandeja de salida: se entregan igual, en su turno.

### `butler outbox` completo

Cada línea es `<id> <estado>`, seguida de ` failures=<n>` si el mensaje tiene fallos, de ` retry=<hora>` si está `pending` con un reintento programado, y del texto:

```text
m1 pending failures=1 retry=2026-11-14T09:00:30Z "Good morning!"
m2 delivered "Dentist at 17:00."
m3 failed failures=3 "Call Ana."
```

## Ejemplo

```sh
printf 'Hi' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Good morning!\"}"}},{"id":"c2","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
service-reply 503 <<'JSON'
{}
JSON
butler dispatch
butler outbox
BUTLER_NOW=2026-11-14T09:00:29Z butler dispatch
BUTLER_NOW=2026-11-14T09:00:30Z butler dispatch
service-requests
```

Salida esperada:

```text
queued e1
run s1 e1: sent m1 m2
retry m1 at 2026-11-14T09:00:30Z (HTTP 503)
m1 pending failures=1 retry=2026-11-14T09:00:30Z "Good morning!"
m2 pending "Dentist at 17:00."
waiting m1 until 2026-11-14T09:00:30Z
delivered m1
delivered m2
request 1: POST /messages
  content-type: application/json
  idempotency-key: m1
  body: {"id":"m1","text":"Good morning!"}
request 2: POST /messages
  content-type: application/json
  idempotency-key: m1
  body: {"id":"m1","text":"Good morning!"}
request 3: POST /messages
  content-type: application/json
  idempotency-key: m2
  body: {"id":"m2","text":"Dentist at 17:00."}
```

El 503 detuvo el primer despacho antes de `m2`. A las 09:00:29 el reintento aún no tocaba; a las 09:00:30 se entregaron los dos, en orden. Las dos peticiones de `m1` llevan la misma clave.

## Pistas de implementación

- Guarda cada mensaje en cuanto cambie su estado: si el despachador muere a la mitad, los ya entregados no se vuelven a enviar.
- Cuenta las entregas de la última hora una vez al empezar y súmale las que hagas en esta pasada.
- Reutiliza la función de `POST` con JSON de `send_email`, agregando la cabecera de idempotencia.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/dispatch.sh` y ejecuta `sh harness/run.sh < /tmp/dispatch.sh`. Prueba también `service-reply 400` y `BUTLER_MAX_MESSAGES_PER_HOUR=1`. Después ejecuta `shipcode test`: con esta etapa en verde, tu agente tiene las cinco piezas.

## Pruébalo con un modelo real

Con todas las pruebas en verde, puedes usar `butler` con OpenRouter (cada petición consume créditos de tu cuenta) y un servicio de entrega propio, por ejemplo un webhook de Slack detrás de un pequeño adaptador que reciba `POST /messages`:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
alias butler='python3 /ruta/a/tu/proyecto/main.py'
printf 'Remind me to call Ana tomorrow at 10' | butler ingest chat m1
butler work && butler outbox
```

En TypeScript el alias es `node /ruta/a/tu/proyecto/src/index.ts`. Para que trabaje solo, prográmalo con `cron`: `butler tick; butler work; butler dispatch` cada minuto. El candado evita que dos workers se encimen.

Ideas para seguir: compactar sesiones largas con un resumen hecho por el modelo, una revisión periódica que limpie la memoria (lo que el artículo llama _dreaming_), un proxy que añada las credenciales del correo para que el agente nunca las tenga, o evaluar cuántos mensajes son demasiados.

## Si una prueba falla

- `retries-with-backoff` entrega `m2` en el primer despacho: tras un fallo temporal, detente.
- `doubles-the-wait` muestra 30 segundos en el tercer reintento: la espera se duplica con cada fallo.
- `same-key-after-a-dropped-connection` muestra `(none)`: envía `Idempotency-Key` en cada intento.
- `permanent-errors-fail-the-row` deja `m1` pendiente: un 400 no se reintenta.
- `paces-deliveries` entrega `m3` a las 09:59:59: cuenta las entregas con hora posterior a «ahora menos una hora».
- `requires-the-service-url` muestra peticiones: valida el entorno antes de enviar nada.

## Criterios de aceptación

- Entrega los mensajes pendientes en orden con su clave de idempotencia.
- Ante un 503 reintenta más tarde según el reloj y conserva el orden.
- Cada reintento espera el doble: 30, 60 y 120 segundos.
- Tras una conexión cortada reintenta con la misma clave.
- Un 400 marca el mensaje como fallido y sigue con el siguiente.
- Tras `BUTLER_MAX_ATTEMPTS` fallos el mensaje queda fallido.
- Un 429 se reintenta como un error temporal.
- No entrega más de `BUTLER_MAX_MESSAGES_PER_HOUR` mensajes por hora.
- Entrega también las solicitudes de aprobación.
- Sin `BUTLER_SERVICE_URL` termina con código 2 sin entregar nada.
- Sin mensajes pendientes no imprime nada ni hace peticiones.
