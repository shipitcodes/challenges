## Tu primera petición al modelo

Ya conoces el protocolo Chat Completions. En esta etapa conviertes la plantilla en una CLI real: `agent "<tarea>"` lee su configuración del entorno, envía la tarea al modelo con un `POST` HTTP e imprime la respuesta. Todavía no hay herramientas: el modelo contesta con texto y tu agente lo muestra.

## Cómo empezar

1. Abre el README de la plantilla de tu lenguaje. Tu código va en `main.py` (Python) o `src/index.ts` (TypeScript); `harness/` es el arnés de pruebas y **no debes modificarlo**.
2. `shipcode.yml` ejecuta `sh harness/run.sh`. Cada prueba le pasa por stdin un escenario `sh` que prepara el modelo falso y llama a tu programa como `agent`.
3. La plantilla está incompleta a propósito: imprime `error: implementa el agente...` y termina con código 1, así que todas las pruebas fallan al principio.
4. Usa solo la biblioteca estándar: el [cliente HTTP incluido](ref:http-client "Python: urllib.request · TypeScript: fetch"), [JSON](ref:json "Python: módulo json · TypeScript: JSON.parse y JSON.stringify") y las [variables de entorno](ref:env "Python: os.environ · TypeScript: process.env"). No instales SDKs.

## El contrato de esta etapa

### Argumentos

Tu programa recibe **exactamente un argumento**: la tarea. Si no hay argumentos, hay más de uno o la tarea es la cadena vacía, escribe en stderr una línea como `error: usage: agent "<task>"` (debe contener `usage`), no hagas ninguna petición y termina con código **2**.

### Configuración

| Variable              | Si falta o está vacía          | Uso                                               |
| --------------------- | ------------------------------ | ------------------------------------------------- |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Quita las `/` finales y añade `/chat/completions` |
| `OPENROUTER_API_KEY`  | no envíes `Authorization`      | Envía `Authorization: Bearer <key>`               |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           | Valor del campo `model`                           |

Las pruebas fijan `OPENROUTER_BASE_URL` hacia el modelo falso; los valores por omisión son los del proveedor real para que puedas usar tu agente fuera de las pruebas.

### La petición

- Método y URL: `POST {base}/chat/completions`.
- Cabecera `Content-Type: application/json`, exactamente con ese valor.
- Cuerpo JSON con `model` y `messages`. En la siguiente etapa añadirás `tools`.
- `messages` empieza siempre con estos dos mensajes, en este orden:
  1. `{"role": "system", "content": SYSTEM}`
  2. `{"role": "user", "content": <la tarea tal cual>}`

`SYSTEM` es este texto exacto, sin salto de línea final (las pruebas lo comparan byte a byte; cópialo):

```text
You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
```

El orden de las claves y los espacios de tu JSON no importan: el modelo falso decodifica el cuerpo antes de mostrarlo.

### La respuesta

Con un estado 2xx, decodifica el cuerpo y toma `choices[0].message`. Si su `content` es una cadena, es la **respuesta final**: escríbela en stdout seguida de un salto de línea y termina con código **0**. Ignora los demás campos (`id`, `usage`, `finish_reason`...).

### Errores

Ninguno escribe en stdout. Todos escriben una línea que empieza con `error:` en stderr y terminan con código **1**:

| Situación                                                                            | stderr debe contener               |
| ------------------------------------------------------------------------------------ | ---------------------------------- |
| Estado HTTP fuera de 200–299 (aunque el cuerpo no sea JSON)                          | `HTTP <estado>`, p. ej. `HTTP 401` |
| No se pudo conectar o la conexión se cerró sin respuesta                             | `cannot reach the model API`       |
| Cuerpo 2xx que no es JSON, sin `choices`, `choices` vacío, sin `message` o sin texto | `invalid response`                 |

Formato recomendado: `error: model API returned HTTP 401: No auth credentials found` (añade `error.message` del cuerpo si existe), `error: cannot reach the model API: <detalle>` y `error: invalid response from the model API`. Nunca dejes escapar una excepción sin capturar: un traceback no cumple el contrato.

## Ejemplo completo

Escenario de una prueba (stdin de `harness/run.sh`):

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"I can see the current directory."},"finish_reason":"stop"}]}
JSON
OPENROUTER_MODEL=test/model agent "List the files you can see"
model-requests
model-requests messages
```

Salida esperada:

```text
I can see the current directory.
request 1: POST /api/v1/chat/completions
  authorization: (none)
  content-type: application/json
  model: "test/model"
request 1: 2 messages
  {"role":"system","content":"You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary."}
  {"role":"user","content":"List the files you can see"}
```

La primera línea la imprime tu agente; el resto, el ayudante `model-requests`.

### Cómo leer `model-requests`

- Sin argumentos: por cada petición, el método y la ruta, las cabeceras `authorization` y `content-type` (`(none)` si faltan) y el campo `model` como literal JSON.
- `messages [N]`: los mensajes de cada petición (o solo de la petición N), uno por línea. Para que sean legibles, muestra solo `role`, `tool_call_id`, `content` y `tool_calls`, en ese orden, y escribe `content` como `null` si falta. Si la petición N nunca llegó, imprime `request N: not received`.
- `tools [NOMBRE]`: los nombres de las herramientas declaradas y, con `NOMBRE`, el JSON completo de esa herramienta con las claves ordenadas.
- Si tu agente no hizo ninguna petición: `no requests`.

## Pistas de implementación

- Valida los argumentos **antes** de leer la configuración y de llamar al modelo.
- Construye el cuerpo como un diccionario u objeto y serialízalo con tu biblioteca JSON; envíalo como bytes UTF-8.
- Python: `urllib.request.Request(url, data=..., headers=..., method="POST")` y `urllib.request.urlopen(...)`. Un estado no 2xx lanza `urllib.error.HTTPError`, que tiene `.code` y `.read()`. Una conexión rechazada lanza `urllib.error.URLError`; una cerrada sin respuesta, `http.client.RemoteDisconnected`. Ambas son `OSError`; los errores de protocolo son `http.client.HTTPException`. Captura `HTTPError` primero.
- TypeScript: `fetch(url, { method: "POST", headers, body })` **no** lanza con 4xx/5xx: revisa `response.ok` y `response.status`. Sí lanza `TypeError` si la red falla (el detalle está en `error.cause`). Lee el cuerpo con `await response.text()` y decodifícalo dentro de `try`. Termina con `process.exitCode = 1` para no cortar la salida.
- Fija `Content-Type` a mano: sin hacerlo, `urllib` envía `application/x-www-form-urlencoded` y `fetch` envía `text/plain;charset=UTF-8`.

## Casos borde

- La tarea y la respuesta pueden tener acentos y emoji: codifica y decodifica en UTF-8.
- `OPENROUTER_BASE_URL` puede terminar en `/`, o tener otra ruta (`http://host/compat/v1`): no fijes `/api/v1` en el código.
- Un HTTP 502 puede traer HTML en lugar de JSON: el mensaje de error del cuerpo es opcional.
- Si `OPENROUTER_API_KEY` está vacía, no envíes `Authorization: Bearer ` con la key vacía.

## Cómo probarlo localmente

Desde la raíz de tu proyecto:

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Hello!"},"finish_reason":"stop"}]}
JSON
OPENROUTER_API_KEY=sk-test agent "Say hello"
model-requests
model-requests messages
EOF
echo "exit=$?"
```

Para un error, encola `model-reply 401` o `model-reply drop` y usa `agent "..." || echo "exit=$?"`. Después ejecuta `shipcode test` y, cuando todo pase, `shipcode submit`.

## Si una prueba falla

- `content-type: application/x-www-form-urlencoded` o `text/plain;charset=UTF-8`: falta la cabecera.
- `request 1: POST /api/v1//chat/completions`: no quitaste la barra final de la base URL.
- `model: (none)` o `body is not valid JSON`: el cuerpo no es un objeto JSON con `model`.
- `authorization: Bearer ` en una prueba sin key, o `(none)` en la prueba con key: revisa cómo lees `OPENROUTER_API_KEY`.
- Ves un traceback, `TypeError: fetch failed` o `exit=1` precedido de texto: captura las excepciones y no escribas en stdout antes de tener la respuesta final.
- `requires-exactly-one-task` muestra una petición: validaste los argumentos demasiado tarde.
- En stderr aparece `fake-model: aviso: la petición 2 no tiene respuesta programada`: tu agente hizo más peticiones de las que el escenario esperaba.

## Criterios de aceptación

- Imprime en stdout el `content` de la respuesta y un salto de línea, con código 0.
- Envía `POST {base}/chat/completions` con `Content-Type: application/json`, el modelo de `OPENROUTER_MODEL` y los mensajes `system` y `user` exactos.
- Usa `openai/gpt-4o-mini` cuando falta `OPENROUTER_MODEL`.
- Envía `Authorization: Bearer <key>` solo cuando hay key.
- Respeta `OPENROUTER_BASE_URL`, con o sin barra final.
- Ante un HTTP 401 termina con 1, sin stdout y con `HTTP 401` en stderr.
- Ante un HTTP 502 con cuerpo HTML hace lo mismo con `HTTP 502`.
- Ante una conexión cerrada sin respuesta termina con 1 y `cannot reach the model API`.
- Ante una respuesta 200 sin `choices` termina con 1 y `invalid response`.
- Sin tarea, con tarea vacía o con dos argumentos termina con 2, `usage` en stderr y sin peticiones.
- Conserva texto UTF-8 en la tarea enviada y en la respuesta impresa.
