## Describe una herramienta

Para que el modelo pueda pedir una acción, necesita saber cómo se llama y qué datos acepta. Añade a cada petición el arreglo `tools` junto a `model` y `messages`. Sigue imprimiendo las respuestas de texto. Todavía no ejecutes herramientas.

Fíjate en `read_file`. Su `description` explica cuándo usarla. En el [esquema JSON](https://json-schema.org/understanding-json-schema/reference/object "Cómo describir las propiedades de un objeto"), `properties` define los parámetros y `required` indica cuáles son obligatorios. El modelo puede pedir un archivo entero con solo indicar `path`.

## Declara las tres herramientas

Declara `read_file`, `write_file` y `patch_file`, en ese orden. Abre el bloque de abajo para ver las definiciones exactas. Puedes copiar el arreglo. Conserva las descripciones en inglés y el orden de los arreglos. Las claves de cada objeto pueden ir en cualquier orden. Mantén la respuesta en formato JSON sin activar `stream`.

> [!TIP] Ver los tres esquemas completos
>
> ```json
> [
>   {
>     "type": "function",
>     "function": {
>       "name": "read_file",
>       "description": "Read a text file from the workspace. Returns its lines numbered as 'N: text'. Use start_line and end_line (1-based, inclusive) to read only part of it.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "start_line": {
>             "type": "integer",
>             "description": "First line to return (1-based, inclusive)"
>           },
>           "end_line": {
>             "type": "integer",
>             "description": "Last line to return (1-based, inclusive)"
>           }
>         },
>         "required": ["path"]
>       }
>     }
>   },
>   {
>     "type": "function",
>     "function": {
>       "name": "write_file",
>       "description": "Create a file or replace its whole content. Parent directories are created as needed.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "content": {
>             "type": "string",
>             "description": "Complete new content of the file"
>           }
>         },
>         "required": ["path", "content"]
>       }
>     }
>   },
>   {
>     "type": "function",
>     "function": {
>       "name": "patch_file",
>       "description": "Replace one exact, unique occurrence of old_str with new_str in a file. Copy old_str from the file without the line-number prefixes.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "old_str": {
>             "type": "string",
>             "description": "Exact text to replace; it must appear exactly once"
>           },
>           "new_str": {
>             "type": "string",
>             "description": "Replacement text"
>           }
>         },
>         "required": ["path", "old_str", "new_str"]
>       }
>     }
>   }
> ]
> ```

## Comprueba la declaración

En el escenario local, usa `model-requests tools`. Debe mostrar `request 1: read_file, write_file, patch_file`.

> [!TIP] Cómo aislar un esquema incorrecto
>
> Usa `model-requests tools read_file` para ver solo esa declaración. Verifica que los números de línea tengan tipo `integer` y que solo `path` aparezca en `required`.
