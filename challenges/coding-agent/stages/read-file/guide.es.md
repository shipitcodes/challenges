## Tu agente empieza a actuar

Tu agente ya envía la tarea con las tres herramientas declaradas e imprime las respuestas de texto. Ahora atiende la primera **llamada a herramienta**: cuando el modelo pide `read_file`, tu programa lee un archivo real del workspace, le devuelve el resultado y vuelve a preguntar. Es la primera ronda del ciclo del agente.

## La ronda de herramienta

Una respuesta pide herramientas cuando `choices[0].message.tool_calls` es un arreglo **no vacío**. Entonces:

1. Añade al historial el mensaje del asistente con `role`, `content` y `tool_calls` **tal como llegaron**. Si `content` llegó como `null`, envíalo como `null`.
2. Por cada llamada, decodifica `function.arguments` (es una cadena JSON), ejecuta la herramienta y añade un mensaje `{"role": "tool", "tool_call_id": <id de la llamada>, "content": <resultado>}`.
3. Envía una nueva petición con el mismo `model`, las mismas `tools` y el historial ampliado.
4. Si esa respuesta trae texto, es la respuesta final: imprímela como antes.

En esta etapa cada escenario tiene una sola ronda con una sola llamada a `read_file`; las rondas múltiples llegan en la última etapa. Si ya escribes un ciclo, mejor: las pruebas de esta etapa seguirán pasando.

Un resultado que empieza con `error:` **no es un fallo de tu programa**: es información para el modelo. Tu agente lo envía, continúa y termina con código 0 si después llega una respuesta final.

## Qué hace `read_file`

Argumentos: `path` (cadena), y opcionales `start_line` y `end_line` (enteros, contados desde 1, inclusivos). En esta etapa las llamadas siempre traen argumentos con el tipo correcto.

### Rutas dentro del workspace

El workspace es el directorio actual. Una ruta se **rechaza** si empieza con `/` o si alguno de sus segmentos separados por `/` es exactamente `..`. El resultado es entonces `error: path must stay inside the workspace: <path>`. Es una regla léxica y estricta: también rechaza `src/../a.txt`. Así el modelo no puede leer secretos fuera del proyecto, como `../.env` o `/etc/passwd`.

### Resultado

Aplica estas reglas en orden; `<path>` es la ruta tal como la envió el modelo:

1. Ruta rechazada → `error: path must stay inside the workspace: <path>`.
2. No existe un archivo regular en esa ruta (falta o es un directorio) → `error: file not found: <path>`.
3. Lee el archivo como texto UTF-8, sin convertir finales de línea. Divide el texto en líneas por `\n`; un `\n` final no crea una línea vacía extra (`"a\nb\n"` y `"a\nb"` tienen 2 líneas). Un `\r` queda como parte de la línea.
4. Archivo sin líneas → `(empty file)`.
5. `start` = `start_line`, o 1 si falta. Si `start` < 1 → `error: invalid line range`.
6. Si `start` es mayor que el total de líneas → `error: start_line <start> is past the last line (<total>)`.
7. `end` = `end_line`, o el total si falta. Si `end` < `start` → `error: invalid line range`.
8. Si `end` supera el total, recórtalo al total. El resultado son las líneas de `start` a `end`, cada una como `<número>: <texto>` seguida de `\n`.

| Archivo `letters.txt` = `alpha`…`epsilon` (5 líneas) | Resultado                                        |
| ---------------------------------------------------- | ------------------------------------------------ |
| sin rango                                            | `1: alpha\n2: beta\n…5: epsilon\n`               |
| `start_line: 2, end_line: 4`                         | `2: beta\n3: gamma\n4: delta\n`                  |
| `start_line: 4`                                      | `4: delta\n5: epsilon\n`                         |
| `start_line: 3, end_line: 99`                        | `3: gamma\n4: delta\n5: epsilon\n`               |
| `start_line: 10`                                     | `error: start_line 10 is past the last line (5)` |
| `start_line: 3, end_line: 2`                         | `error: invalid line range`                      |

## Ejemplo completo

```sh
printf 'first line\nsecond line\nthird line\n' > notes.txt
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"The file has three lines."},"finish_reason":"stop"}]}
JSON
agent "How many lines does notes.txt have?"
model-requests messages 2
```

Salida esperada (la línea del mensaje `system` se abrevia aquí con `…`; en la prueba aparece completa):

```text
The file has three lines.
request 2: 4 messages
  {"role":"system","content":"You are a coding agent. …"}
  {"role":"user","content":"How many lines does notes.txt have?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]}
  {"role":"tool","tool_call_id":"call_read_1","content":"1: first line\n2: second line\n3: third line\n"}
```

## Pistas de implementación

- Decodifica `arguments` con tu [biblioteca JSON](ref:json "Python: json.loads · TypeScript: JSON.parse"): llega como texto, por ejemplo `"{\"path\":\"notes.txt\"}"`.
- Python: comprueba con `os.path.isfile` y abre con `open(path, encoding="utf-8", newline="")`; sin `newline=""` Python convierte `\r\n` en `\n`. Usa `texto.split("\n")`, no `splitlines()`, que también corta en otros caracteres.
- TypeScript: usa [node:fs](ref:fs "Python: os.path y open · TypeScript: existsSync, statSync y readFileSync") con `statSync(path).isFile()` (tras `existsSync`) y `readFileSync(path, "utf8")`.
- Separa la herramienta del protocolo: una función que recibe los argumentos ya decodificados y devuelve la cadena de resultado es fácil de probar sola.
- Imprimir en stderr una traza como `[tool] read_file notes.txt` te ayudará al usar un modelo real; las pruebas no revisan stderr en los casos exitosos.

## Cómo probarlo localmente

Copia el ejemplo completo en un archivo, por ejemplo `/tmp/read.sh`, y ejecuta desde la raíz del proyecto:

```sh
sh harness/run.sh < /tmp/read.sh
```

Cambia los argumentos de `read_file` en el primer `model-reply` para probar rangos y errores. Luego ejecuta `shipcode test`.

## Si una prueba falla

- `request 2: not received`: tu agente no hizo la segunda petición (quizá imprimió el `content` nulo y terminó).
- Falta el mensaje `assistant` o aparece con `"content":""`: copia `content` tal como llegó, también cuando es `null`.
- `"tool_call_id":null` o un id distinto: usa el `id` de la llamada que estás respondiendo.
- Una línea extra como `4: \n`: el `\n` final no crea una línea.
- `request 2: no tools` en `resends-model-and-tools`: las herramientas se envían en **cada** petición.
- La prueba de `../secret.txt` muestra `TOP SECRET`: revisa la regla de rutas antes de abrir el archivo.

## Criterios de aceptación

- Ejecuta `read_file` y envía el resultado en un mensaje `tool` con el `tool_call_id` correcto, después del mensaje del asistente.
- La segunda petición repite `model` y `tools`.
- Devuelve solo las líneas de `start_line` a `end_line`.
- Sin `end_line`, lee hasta el final.
- Recorta `end_line` a la última línea.
- Lee archivos en subdirectorios.
- Responde `(empty file)` para un archivo vacío.
- Devuelve `error: file not found: <path>` al modelo y termina con la respuesta final.
- Informa `start_line` posterior a la última línea.
- Informa un rango con `end_line` menor que `start_line`.
- Rechaza rutas con `..`.
- Rechaza rutas absolutas.
