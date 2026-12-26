## Ejecuta un turno con varias llamadas

Imagina que el modelo pide escribir un archivo y leerlo en el mismo turno. Si ejecutas ambas acciones en paralelo, podrías leer la versión anterior.

Cuando `tool_calls` trae varias llamadas:

- Ejecútalas **en orden** y de una en una: la segunda ve los cambios de la primera (escribir y luego leer el mismo archivo funciona).
- Añade **un mensaje `tool` por llamada**, en el mismo orden, cada uno con su propio `tool_call_id`.
- El mensaje del asistente se conserva completo: si trae texto en `content` junto a `tool_calls` (por ejemplo `I will read the first line.`), ese texto va en el historial.
- Una llamada que falla no impide ejecutar las siguientes.
- Solo después de responder todas las llamadas haces la siguiente petición.

## Valida antes de ejecutar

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

> [!TIP] Si faltan resultados después de un error
>
> Prueba con dos llamadas: leer un archivo inexistente y escribir otro. En `model-requests messages 2` debe haber un mensaje `assistant` seguido de dos mensajes `tool`, primero el error y luego la confirmación.
