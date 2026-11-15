## Un despachador que no se rompe

Tu agente ya tiene las tres herramientas y atiende una llamada por turno. Con modelos reales eso no basta: un modelo puede pedir **varias herramientas en el mismo turno**, inventar una herramienta que no existe o enviar argumentos mal formados. En esta etapa conviertes la ejecución en un **despachador**: recibe cada llamada, la valida, la ejecuta y siempre produce una respuesta para el modelo. Ninguna llamada inválida detiene al agente.

## El contrato del despachador

Cuando `tool_calls` trae varias llamadas:

- Ejecútalas **en orden** y de una en una: la segunda ve los cambios de la primera (escribir y luego leer el mismo archivo funciona).
- Añade **un mensaje `tool` por llamada**, en el mismo orden, cada uno con su propio `tool_call_id`.
- El mensaje del asistente se conserva completo: si trae texto en `content` junto a `tool_calls` (por ejemplo `I will read the first line.`), ese texto va en el historial.
- Una llamada que falla no impide ejecutar las siguientes.
- Solo después de responder todas las llamadas haces la siguiente petición.

Para cada llamada, valida en este orden y responde con el **primer** problema que encuentres:

1. `function.name` no es `read_file`, `write_file` ni `patch_file` → `error: unknown tool: <name>` (con el nombre recibido, o vacío si falta).
2. `function.arguments` no es una cadena con un **objeto** JSON (JSON truncado, `""`, un arreglo, un número, `null`) → `error: invalid arguments: expected a JSON object`.
3. Revisa los parámetros en el orden del esquema y reporta el primero que falle:

| Herramienta  | Parámetros, en orden                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| `read_file`  | `path` (cadena, obligatorio), `start_line`, `end_line` (enteros, opcionales) |
| `write_file` | `path`, `content` (cadenas, obligatorios)                                    |
| `patch_file` | `path`, `old_str`, `new_str` (cadenas, obligatorios)                         |

- Un parámetro de cadena que falta o no es cadena → `error: invalid arguments: <param> must be a string`.
- Un parámetro entero opcional que falta o vale `null` se trata como omitido. Si está presente, debe ser un número JSON sin parte decimal (`2` y `2.0` valen 2); los booleanos y las cadenas como `"2"` no son enteros → `error: invalid arguments: <param> must be an integer`.
- Los parámetros que no están en el esquema se ignoran.

Si todo es válido, ejecuta la herramienta con sus reglas de las etapas anteriores.

## Ejemplo completo

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_a","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"todo.txt\",\"content\":\"buy milk\\n\"}"}},{"id":"call_b","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"todo.txt\",\"old_str\":\"milk\",\"new_str\":\"oat milk\"}"}},{"id":"call_c","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"todo.txt\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"todo.txt is ready."},"finish_reason":"stop"}]}
JSON
agent "Create todo.txt"
cat todo.txt
model-requests messages 2
```

Las últimas líneas de la salida muestran tres respuestas, una por id y en orden:

```text
  {"role":"tool","tool_call_id":"call_a","content":"File written: todo.txt"}
  {"role":"tool","tool_call_id":"call_b","content":"File patched: todo.txt"}
  {"role":"tool","tool_call_id":"call_c","content":"1: buy oat milk\n"}
```

Y con argumentos de tipos incorrectos, cada llamada recibe su propio diagnóstico:

| `arguments` de `read_file`                                 | Resultado                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------- |
| `{"path": "notes.txt", "start_line": "2"}`                 | `error: invalid arguments: start_line must be an integer` |
| `{"path": 7}`                                              | `error: invalid arguments: path must be a string`         |
| `{"path": "notes.txt", "end_line": true}`                  | `error: invalid arguments: end_line must be an integer`   |
| `{"path": "notes.txt", "start_line": 1.5}`                 | `error: invalid arguments: start_line must be an integer` |
| `{"path": "notes.txt", "start_line": null, "end_line": 2}` | `1: first line\n2: second line\n`                         |

## Pistas de implementación

- Una tabla de herramientas (nombre → función y lista de parámetros) evita una cadena de `if` repetida y hace que el orden de validación salga solo.
- Envuelve la decodificación de `arguments` en un `try`: `json.loads("")` y `JSON.parse("")` lanzan excepciones.
- Python: `bool` es subclase de `int`, así que `isinstance(True, int)` es `True`. Descarta los booleanos antes de aceptar un número y usa `float(valor).is_integer()` para la parte decimal; convierte a `int` antes de numerar líneas.
- TypeScript: `typeof valor === "number" && Number.isInteger(valor)` ya rechaza booleanos, cadenas y `1.5`.
- Mantén el despachador como una función que recibe una llamada y **siempre** devuelve una cadena; así el ciclo no necesita casos especiales.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/dispatch.sh` y ejecuta `sh harness/run.sh < /tmp/dispatch.sh`. Cambia el nombre de una herramienta por `run_shell` o el `arguments` por `"[]"` y comprueba que el agente sigue y termina con código 0. Después ejecuta `shipcode test`.

## Si una prueba falla

- Solo aparece la respuesta de la primera llamada: recorre todo el arreglo `tool_calls`.
- Los ids aparecen intercambiados: responde en el mismo orden en que llegaron las llamadas.
- `"content":null` en lugar del texto del asistente: copia `content` tal como llegó.
- Un traceback de `JSONDecodeError` o `SyntaxError`: la decodificación de `arguments` no está protegida.
- `end_line: true` lee una línea: estás aceptando booleanos como enteros.
- `start_line: null` produce un error: `null` en un parámetro opcional significa omitido.
- `out.txt not created` no aparece: escribiste un archivo aunque faltaba `content`.

## Criterios de aceptación

- Ejecuta varias llamadas de un turno en orden, con un mensaje `tool` por cada id.
- Conserva en el historial el texto que acompaña a las `tool_calls`.
- Responde `error: unknown tool: <name>` ante una herramienta desconocida y continúa.
- Responde `error: invalid arguments: expected a JSON object` ante JSON truncado, un arreglo o una cadena vacía.
- Informa el primer argumento obligatorio que falta.
- Informa argumentos de tipo incorrecto: cadena por entero, número por cadena, booleano o decimal.
- Trata `null` en un argumento opcional como omitido.
- Un fallo no impide ejecutar las demás llamadas del turno.
