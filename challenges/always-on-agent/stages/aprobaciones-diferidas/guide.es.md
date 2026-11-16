## Preguntar sin quedarse esperando

Bloquear es fácil; lo difícil es **preguntar**. Un agente interactivo puede detenerse y esperar a que respondas, pero un agente en segundo plano no: nadie está mirando, y un proceso esperando horas a una persona ocupa el worker y la bandeja.

El artículo resuelve esto con la **llamada diferida**: cuando una herramienta necesita aprobación, la ejecución termina en ese punto con la sesión guardada a mitad de la llamada, y la solicitud viaja a la persona por la bandeja de salida. Cuando la persona responde, su respuesta entra como un evento más en la bandeja, y una ejecución nueva retoma la sesión exactamente donde quedó. Mientras tanto, el worker sigue atendiendo otros eventos.

```mermaid
---
title: Una llamada diferida
---
sequenceDiagram
  participant W as butler work
  participant O as Bandeja de salida
  participant P as La persona
  participant I as Bandeja
  W->>W: send_email con modo ask
  W->>O: approval a1: send_email {...}
  Note over W: la ejecución termina, la sesión queda a mitad de la llamada
  P->>I: butler approve a1 allow
  W->>I: toma el evento approval a1
  W->>W: retoma la sesión, ejecuta send_email y sigue el ciclo
```

## El contrato

### Diferir una llamada

Cuando una llamada válida tiene modo `ask` (el modo por omisión de `send_email`, o el que `policy.json` asigne a cualquier herramienta):

1. Las llamadas anteriores del mismo mensaje del asistente ya se ejecutaron y tienen su mensaje `tool`. La llamada diferida y las posteriores **no** se ejecutan ni reciben resultado todavía.
2. La ejecución termina sin otra petición al modelo, y **confirma** como si hubiera terminado bien: los mensajes que ya envió, los seguimientos y la transcripción hasta ese punto. La sesión queda **en espera** de la aprobación, recordando la llamada diferida y las posteriores.
3. Se crea la aprobación `a1`, `a2`... y, en la bandeja de salida, un mensaje para la persona con el texto `approval <id>: <herramienta> <arguments>`, donde `arguments` es la cadena exacta que envió el modelo.
4. El evento queda `done` y la línea de la ejecución termina en `waiting for approval <id>`. Si además envió mensajes: `run s1 e1: sent m1, waiting for approval a1`.

### `butler approve ID allow|deny`

- Con otra forma: `error: usage: butler approve ID allow|deny` y código 2.
- Si no existe una aprobación con ese id: `error: unknown approval: <ID>` y código 1.
- Si existe, registra un evento con origen `approval`, id `ID` y cuerpo `allow` o `deny`, con la deduplicación de siempre: imprime `queued <evento>`, o `duplicate <evento>` si ya había una decisión, aunque la nueva sea distinta. La primera decisión es la que cuenta.

### Retomar la sesión

Un evento `approval` se atiende siempre **solo**, nunca en lote. Su ejecución:

1. Retoma la sesión de la aprobación (la línea muestra su número) sin agregar ningún mensaje `user`.
2. Agrega el mensaje `tool` de la llamada diferida: con `allow`, ejecuta la herramienta sin volver a consultar la política; con `deny`, el resultado es `error: the person denied this call`.
3. Ejecuta las llamadas posteriores en orden, cada una con su política: alguna podría diferirse otra vez.
4. Si nada quedó en espera, sigue el ciclo de siempre: petición al modelo, herramientas, respuesta final.

Una llamada diferida en la respuesta número `BUTLER_MAX_STEPS` deja la ejecución en espera; no la hace fracasar. En cambio, si la ejecución de una aprobación llega al límite de pasos, fracasa como cualquier otra y además **cierra** su sesión: la sesión deja de esperar y los siguientes eventos de su hilo abren una sesión nueva, porque la transcripción quedó con una llamada sin resultado. Un error del modelo, como siempre, devuelve el evento `approval` a pendiente para reintentarlo.

Mientras una sesión espera, los eventos de **su hilo** se quedan pendientes: el worker los salta y atiende los demás. Cuando llega la decisión, la ejecución de la aprobación va primero y después los eventos del hilo retoman la misma sesión.

### Orígenes reservados

Ahora que `timer`, `schedule` y `approval` tienen un significado propio, `butler ingest` los rechaza: `error: source <origen> is reserved` y código 2. Solo `butler tick` y `butler approve` registran esos eventos; un webhook no puede hacerse pasar por una aprobación.

## Ejemplo

```sh
printf 'Ask Ana for the invoice' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_email","arguments":"{\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"}}]}}]}
JSON
butler work
butler outbox
butler approve a1 allow
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
model-requests messages 2
```

Salida esperada:

```text
queued e1
run s1 e1: waiting for approval a1
m1 pending "approval a1: send_email {\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"
queued e2
run s1 e2: nothing to send
request 2: 4 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nAsk Ana for the invoice"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_email","arguments":"{\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Email sent to ana@example.com"}
```

La primera ejecución hizo una sola petición. La segunda retomó `s1`, ejecutó el correo y continuó: su petición lleva la transcripción guardada más el resultado.

## Pistas de implementación

- Representa «diferir» como una salida especial de la función que ejecuta herramientas (una excepción propia o un valor distinto), para que el ciclo sepa que debe detenerse.
- Guarda en la sesión la llamada diferida y la lista de las posteriores; guarda en la aprobación a qué sesión pertenece.
- Al elegir el siguiente lote, salta los eventos de un hilo cuya sesión está en espera, pero nunca los eventos `approval`.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/approve.sh` y ejecuta `sh harness/run.sh < /tmp/approve.sh`. Cambia `allow` por `deny` y revisa el resultado de la herramienta en `model-requests messages 2`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `defers-by-default` muestra una petición al servicio: con `ask`, la herramienta no se ejecuta hasta la decisión.
- `defers-by-default` muestra la petición 2: la ejecución termina en cuanto difiere una llamada.
- `approve-allows-and-resumes` muestra `run s2`: el evento `approval` retoma la sesión de la aprobación.
- `later-calls-wait-for-the-decision` ejecuta `Done asking.` antes de la decisión: las llamadas posteriores también esperan.
- `waiting-thread-holds-events` atiende `e2` antes de la aprobación: salta los eventos del hilo en espera.
- `reserves-internal-sources` acepta `approval`: rechaza los orígenes reservados en `ingest`.

## Criterios de aceptación

- Sin política, `send_email` deja la ejecución en espera de aprobación.
- Al aprobar, retoma la sesión, ejecuta la llamada y continúa.
- Al denegar, el modelo recibe un error y la sesión continúa.
- La decisión se registra una vez: repetirla es un duplicado.
- Rechaza aprobaciones desconocidas (código 1) y decisiones no válidas (código 2).
- Las llamadas anteriores se ejecutan y las posteriores esperan la decisión.
- Mientras espera, los eventos de su hilo quedan pendientes.
- `ask` funciona con cualquier herramienta.
- Si la ejecución de la aprobación falla, la sesión se cierra y el hilo empieza otra.
- `ingest` rechaza los orígenes reservados `timer`, `schedule` y `approval`.
