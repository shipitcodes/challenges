## Cómo sabe el modelo qué herramientas existen

Tu agente ya envía la tarea y muestra la respuesta. Ahora le dices al modelo **qué puede pedirte**. Un modelo no ve tu código: solo conoce las herramientas que declaras en el campo `tools` de cada petición. Con esa lista decide si contesta con texto o si pide, por ejemplo, leer un archivo.

En esta etapa no ejecutas ninguna herramienta todavía; solo las declaras. Las implementarás una por una en las etapas siguientes.

## Anatomía de una declaración

Cada herramienta es un objeto con `"type": "function"` y un objeto `function` con tres campos:

- `name`: el identificador que el modelo usará en `tool_calls` (`read_file`).
- `description`: texto para el modelo. Es parte del «prompt»: una buena descripción explica qué hace la herramienta y cómo usarla bien (por ejemplo, que `old_str` se copia sin los números de línea).
- `parameters`: un [esquema JSON de objeto](https://json-schema.org/understanding-json-schema/reference/object "properties describe cada campo; required lista los obligatorios"). `properties` describe cada argumento con su [tipo](https://json-schema.org/understanding-json-schema/reference/type "string, integer, number, boolean, object, array o null") y `required` lista los obligatorios. Los demás son opcionales.

El modelo genera los argumentos siguiendo ese esquema y los envía como una cadena JSON en `function.arguments`. El esquema es una guía para el modelo, no una garantía: en la etapa del despachador validarás lo que llegue.

## El contrato de esta etapa

Desde ahora, **cada** petición incluye el campo `tools` con exactamente este arreglo: tres herramientas, en este orden y con estos textos. Tu cuerpo queda con `model`, `messages` y `tools`. No añadas `stream`: tu agente espera una respuesta JSON completa, no un flujo de eventos.

```json
[
  {
    "type": "function",
    "function": {
      "name": "read_file",
      "description": "Read a text file from the workspace. Returns its lines numbered as 'N: text'. Use start_line and end_line (1-based, inclusive) to read only part of it.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "start_line": {
            "type": "integer",
            "description": "First line to return (1-based, inclusive)"
          },
          "end_line": {
            "type": "integer",
            "description": "Last line to return (1-based, inclusive)"
          }
        },
        "required": ["path"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "write_file",
      "description": "Create a file or replace its whole content. Parent directories are created as needed.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "content": {
            "type": "string",
            "description": "Complete new content of the file"
          }
        },
        "required": ["path", "content"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "patch_file",
      "description": "Replace one exact, unique occurrence of old_str with new_str in a file. Copy old_str from the file without the line-number prefixes.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "old_str": {
            "type": "string",
            "description": "Exact text to replace; it must appear exactly once"
          },
          "new_str": {
            "type": "string",
            "description": "Replacement text"
          }
        },
        "required": ["path", "old_str", "new_str"]
      }
    }
  }
]
```

Puedes copiar el arreglo tal cual como constante de tu programa. El orden de las claves dentro de cada objeto no importa, pero sí el orden de los elementos de los arreglos (`tools` y cada `required`) y cada carácter de los textos.

Nada más cambia: la respuesta de texto se imprime igual que en la etapa anterior.

## Ejemplo

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
agent "Say done"
model-requests tools
model-requests tools write_file
```

Salida esperada:

```text
Done.
request 1: read_file, write_file, patch_file
request 1: read_file, write_file, patch_file
  {"function":{"description":"Create a file or replace its whole content. Parent directories are created as needed.","name":"write_file","parameters":{"properties":{"content":{"description":"Complete new content of the file","type":"string"},"path":{"description":"File path relative to the workspace root","type":"string"}},"required":["path","content"],"type":"object"}},"type":"function"}
```

`model-requests tools` imprime los nombres declarados en cada petición; con un nombre, imprime además el JSON completo de esa herramienta con las claves ordenadas alfabéticamente (por eso `function` aparece antes que `type`).

## Cómo probarlo localmente

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
agent "Say done"
model-requests tools read_file
model-requests tools patch_file
EOF
```

Compara cada línea con el arreglo de arriba y ejecuta `shipcode test`. Las pruebas de la etapa anterior deben seguir pasando.

## Si una prueba falla

- `request 1: no tools`: no añadiste el campo o lo pusiste dentro de otro objeto.
- Los nombres salen en otro orden: el arreglo `tools` debe seguir el orden `read_file`, `write_file`, `patch_file`.
- `(no tool named read_file)`: el nombre está en otro lugar o mal escrito; va en `function.name`.
- El JSON difiere en una palabra o un punto: copia las descripciones exactas; un error de tecleo basta para fallar.
- `"required":["content","path"]`: el orden de `required` también se compara.

## Criterios de aceptación

- Cada petición declara `read_file`, `write_file` y `patch_file`, en ese orden.
- `read_file` tiene el esquema exacto: `path` obligatorio, `start_line` y `end_line` enteros opcionales.
- `write_file` tiene el esquema exacto: `path` y `content` obligatorios.
- `patch_file` tiene el esquema exacto: `path`, `old_str` y `new_str` obligatorios.
