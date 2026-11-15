## Despertar al agente

Tu bandeja ya guarda eventos. Ahora escribes el **worker**: `butler work` toma los eventos pendientes y los atiende, cada uno en una **ejecución** breve. Una ejecución usa el mismo ciclo que tu agente de código: enviar la conversación al modelo, ejecutar las herramientas que pida y repetir hasta la respuesta final.

La diferencia está en quién lee el resultado. En un chat, la persona lee la respuesta final. Aquí nadie la lee: el agente trabaja en segundo plano, y la persona solo ve lo que el agente decide **enviarle** con la herramienta `send_message`. Ese mensaje no sale directo: va a la **bandeja de salida**, y otra pieza lo entregará en la última etapa. La mayoría de las ejecuciones bien hechas no envían nada.

Cada ejecución trabaja sobre una **sesión**: la transcripción de mensajes y llamadas a herramientas de esa conversación con el modelo. En esta etapa cada ejecución abre una sesión nueva; en la etapa _Sesiones_ algunas retomarán una anterior.

## El contrato de `butler work`

`butler work` no recibe argumentos (con argumentos: `error: usage: butler work` y código 2). Primero valida el entorno, en este orden: `BUTLER_MAX_STEPS`, las variables numéricas que agreguen las etapas siguientes (`BUTLER_MAX_ATTEMPTS`, `BUTLER_RECENT_MESSAGES`, `BUTLER_MAX_SESSION_MESSAGES`) y `BUTLER_NOW`. Después atiende, de uno en uno y en orden de número, los eventos que estaban pendientes al arrancar, y termina.

### Configuración

| Variable              | Si falta o está vacía          | Uso                                                  |
| --------------------- | ------------------------------ | ---------------------------------------------------- |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Quita las `/` finales y añade `/chat/completions`    |
| `OPENROUTER_API_KEY`  | no envíes `Authorization`      | Envía `Authorization: Bearer <key>`                  |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           | Valor del campo `model`                              |
| `BUTLER_MAX_STEPS`    | `10`                           | Máximo de peticiones al modelo en una sola ejecución |

`BUTLER_MAX_STEPS` debe estar formado solo por dígitos y valer al menos 1. Si no, escribe `error: BUTLER_MAX_STEPS must be a positive integer`, no hagas ninguna petición y termina con código **2**.

### Una ejecución, paso a paso

1. Marca el evento como `running` y reserva el número de sesión siguiente: `s1`, `s2`... El número queda usado aunque la ejecución falle después.
2. Arma el prompt de sistema **una vez** para toda la ejecución. Es este texto exacto, en dos líneas y sin salto final, donde la hora es `BUTLER_NOW` (o la hora real):

   ```text
   You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
   Current time: 2026-11-14T09:00:00Z
   ```

3. Arma el mensaje `user` con el evento: una línea `[<id>] <SOURCE> <ID> at <hora de llegada>`, un salto de línea y el cuerpo tal cual. Por ejemplo, `[e1] chat m1 at 2026-11-14T09:00:00Z` seguido de `\nWhat do I have today?`.
4. Envía `POST {base}/chat/completions` con `Content-Type: application/json` y un cuerpo con `model`, `messages` (el `system` y después la transcripción) y `tools`, que en esta etapa declara solo `send_message`.
5. Toma `choices[0].message` y añádelo a la transcripción tal como llegó. Si trae `tool_calls` (una lista no vacía), ejecuta cada llamada en orden, añade un mensaje `tool` con su `tool_call_id` por cada una y vuelve al paso 4. Si no trae llamadas y `content` es una cadena, es la **respuesta final**: la ejecución terminó bien. La respuesta final no se imprime ni se envía a nadie.

### La herramienta `send_message`

Declárala exactamente así (el orden de las claves no importa):

```json
{
  "type": "function",
  "function": {
    "name": "send_message",
    "description": "Send a message to the person. The outbox delivers it later; your final reply is never shown.",
    "parameters": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The message for the person"
        }
      },
      "required": ["text"]
    }
  }
}
```

Cada llamada válida reserva el siguiente id de mensaje (`m1`, `m2`... continuando tras los que ya están en la bandeja de salida) y devuelve `Message <id> queued`. Los errores de las llamadas son los de tu agente de código y no detienen la ejecución:

| Situación                                       | Resultado de la herramienta                              |
| ----------------------------------------------- | -------------------------------------------------------- |
| Nombre desconocido (o ausente)                  | `error: unknown tool: <nombre>` (vacío si falta)         |
| `arguments` no es una cadena con un objeto JSON | `error: invalid arguments: expected a JSON object`       |
| Falta un parámetro de cadena o no es una cadena | `error: invalid arguments: <parámetro> must be a string` |

### Confirmar al terminar

Mientras la ejecución avanza, los mensajes de `send_message` viven solo en la memoria de tu programa. **Cuando la ejecución termina bien**, guárdalos en la bandeja de salida con estado `pending`, marca el evento como `done` e imprime en stdout una línea:

```text
run <sesión> <eventos>: <resultado>
```

El resultado es `sent m1 m2` (los mensajes que envió, en orden) o `nothing to send`. Si la respuesta número `BUTLER_MAX_STEPS` todavía trae `tool_calls`, ejecuta esas llamadas como siempre, pero no hagas otra petición: la ejecución **fracasa**. No confirmes nada (ningún mensaje llega a la bandeja de salida), marca el evento como `failed`, imprime `run s1 e1: failed: step limit reached (<N>)` y sigue con el siguiente evento. Al final, `butler work` termina con código 1 si alguna ejecución fracasó y con 0 si no. Sin eventos pendientes no imprime nada, no llama al modelo y termina con 0.

Confirmar al final es lo que en la etapa _Recuperarse de una caída_ te permitirá reintentar una ejecución interrumpida sin enviar dos veces el mismo mensaje.

Si el modelo responde con un error HTTP, no responde o devuelve algo inválido, termina con código 1 y un mensaje `error:`. Qué pasa con el evento en ese caso lo decides en _Recuperarse de una caída_.

### `butler outbox`

Imprime un mensaje por línea, en orden: `<id> <estado> <texto>`, donde el texto va codificado como cadena JSON en una sola línea, con los caracteres no ASCII sin escapar (lo que producen `json.dumps(texto, ensure_ascii=False)` y `JSON.stringify(texto)` para un texto normal). No acepta argumentos.

## Ejemplo

```sh
printf 'What do I have today?' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
butler work
butler inbox
butler outbox
model-requests messages 2
```

Salida esperada:

```text
queued e1
run s1 e1: sent m1
e1 done chat m1
m1 pending "Dentist at 17:00."
request 2: 4 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nWhat do I have today?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}
  {"role":"tool","tool_call_id":"call_1","content":"Message m1 queued"}
```

## El modelo falso

Las pruebas no usan internet: el arnés arranca un modelo falso en `127.0.0.1` y apunta `OPENROUTER_BASE_URL` hacia él. En los escenarios verás dos ayudantes:

- `model-reply [ESTADO|drop]` encola, leyendo stdin, el cuerpo que el modelo falso devolverá en la siguiente petición (estado 200 por omisión, o `drop` para cerrar la conexión sin responder). Una petición sin respuesta encolada recibe un HTTP 500 y deja un aviso `fake-model:` en stderr.
- `model-requests` muestra lo que recibió: sin argumentos, el método, la ruta, la autorización y el modelo de cada petición; `messages [N]` los mensajes de cada petición (el de sistema aparece como `{"role":"system"}`); `system N` el prompt de sistema completo de la petición N; y `tools NOMBRE` la declaración de una herramienta, con las claves ordenadas.

## Pistas de implementación

- Si terminaste tu agente de código, reutiliza su [cliente HTTP](ref:http-client "Python: urllib.request · TypeScript: fetch") y su ciclo: la ejecución es ese ciclo con otro prompt, otro mensaje `user` y otras herramientas.
- Separa «atender una ejecución» en una función que reciba los eventos y devuelva lo que hay que confirmar (mensajes, resultado). El código que la llama decide qué guardar.
- Calcula los ids de mensaje a partir del último guardado más los que ya reservó esta ejecución.
- La hora de llegada del mensaje `user` es la que guardó `ingest`, no la hora del worker.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/work.sh` y ejecuta `sh harness/run.sh < /tmp/work.sh`. Cambia `model-requests messages 2` por `model-requests system 1` para ver tu prompt de sistema. Después ejecuta `shipcode test`.

## Si una prueba falla

- `uses-the-exact-system-prompt` muestra otra hora: usas el reloj real en lugar de `BUTLER_NOW`.
- `final-reply-is-not-delivered` muestra un mensaje en la bandeja de salida: la respuesta final no se envía.
- `returns-tool-results` muestra `Message m1 queued` dos veces: reserva un id nuevo en cada llamada.
- `processes-every-pending-event` muestra una sola ejecución: atiende todos los eventos pendientes antes de terminar.
- `stops-at-the-step-limit` muestra `m1 pending`: una ejecución fallida no confirma sus mensajes.
- `rejects-invalid-step-limit` muestra peticiones: valida `BUTLER_MAX_STEPS` antes de llamar al modelo.

## Criterios de aceptación

- Atiende un evento, envía un mensaje y lo marca como hecho.
- Envía `POST` a Chat Completions con el evento como mensaje `user`.
- Envía el prompt de sistema exacto con la hora actual.
- Usa `OPENROUTER_MODEL` y envía `OPENROUTER_API_KEY` como `Bearer`.
- Declara `send_message` con su JSON Schema.
- La respuesta final no llega a la persona: nada que enviar.
- Devuelve cada resultado con su `tool_call_id` y numera los mensajes.
- Atiende en orden todos los eventos pendientes, uno por ejecución.
- Responde con error a herramientas desconocidas y argumentos inválidos.
- Al llegar a `BUTLER_MAX_STEPS` marca el evento como fallido y no envía nada.
- Rechaza un `BUTLER_MAX_STEPS` no válido con código 2 y sin peticiones.
- Sin eventos pendientes no hace peticiones ni imprime nada.
