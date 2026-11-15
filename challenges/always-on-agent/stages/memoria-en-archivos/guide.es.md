## Recordar entre ejecuciones

Cada ejecución empieza desde cero: el modelo solo sabe lo que va en su petición. Lo que el agente aprendió ayer (que Ana es la contadora, que la persona no quiere mensajes antes de las 8) se pierde si nadie lo escribe. La **memoria** es ese lugar: un almacén durable, fuera del proceso, que sobrevive a cualquier worker.

Siguiendo a Claude Code y a la herramienta de memoria de la API de Anthropic, tu memoria es un **directorio de archivos** en `BUTLER_HOME/memory/`. La regla de oro del artículo: guarda solo lo que el agente no puede volver a consultar. Si algo vive en otro sistema (un correo, un ticket), guarda un puntero, no una copia.

No todo se carga siempre. Cargar toda la memoria en cada ejecución llenaría el contexto y costaría tokens en cada petición. La división es esta:

| Archivo                               | Lo escribe | Se carga                                   |
| ------------------------------------- | ---------- | ------------------------------------------ |
| `memory/instructions.md`              | la persona | en cada ejecución, en el prompt de sistema |
| `memory/index.md`                     | el agente  | en cada ejecución, en el prompt de sistema |
| `memory/notes/…`, `memory/progress/…` | el agente  | bajo demanda, con `memory_read`            |

El índice es la pieza clave: una lista corta de qué notas existen y de qué tratan, para que el modelo sepa qué pedir.

## El contrato

### Secciones del prompt de sistema

Al armar el prompt de sistema (una vez por ejecución), agrega después de la línea `Current time` una sección por archivo, en este orden:

1. `## Instructions` con el contenido de `memory/instructions.md`.
2. `## Memory index` con el contenido de `memory/index.md`.

Cada sección va precedida de una línea vacía: es `"\n\n## Instructions\n"` seguido del contenido. Quita los saltos de línea (`\n`) del final del contenido. Si el archivo no existe o queda vacío tras quitarlos, omite su sección.

```text
You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
Current time: 2026-11-14T09:00:00Z

## Instructions
Answer in Spanish.
Never message me before 08:00.

## Memory index
- notes/ana.md: Ana, accountant
```

### Las herramientas `memory_read` y `memory_write`

Declara ambas junto a las anteriores:

```json
{
  "type": "function",
  "function": {
    "name": "memory_read",
    "description": "Read a file from your memory directory.",
    "parameters": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "File path relative to the memory directory, like notes/ana.md"
        }
      },
      "required": ["path"]
    }
  }
}
```

```json
{
  "type": "function",
  "function": {
    "name": "memory_write",
    "description": "Create or replace a file in your memory directory.",
    "parameters": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "File path relative to the memory directory, like notes/ana.md"
        },
        "content": {
          "type": "string",
          "description": "The complete new content of the file"
        }
      },
      "required": ["path", "content"]
    }
  }
}
```

Reglas, en este orden, después de validar los argumentos como siempre:

1. **Ruta válida:** no vacía, sin `/` inicial y sin componentes vacíos, `.` ni `..` al separarla por `/` (`notes//a.md` y `notes/../../x` no valen). Si no: `error: invalid memory path: <ruta>`. Para `memory_write`, una ruta que ya es un directorio tampoco vale.
2. `memory_write` sobre `instructions.md`: `error: instructions.md is written by the person`. El agente no puede reescribir sus propias instrucciones: si un mensaje malicioso lo convenciera de hacerlo, el cambio sobreviviría a todas las ejecuciones siguientes.
3. `memory_read` devuelve el contenido del archivo tal cual, o `error: no such memory file: <ruta>` si no existe o es un directorio.
4. `memory_write` crea las carpetas que falten, reemplaza el archivo completo y devuelve `Memory saved: <ruta>`.

A diferencia de los mensajes y los seguimientos, **la memoria se escribe de inmediato**, no al confirmar: el modelo puede leer en la misma ejecución lo que acaba de escribir. Por eso lo escrito se conserva aunque la ejecución falle después.

## Ejemplo

```sh
mkdir -p "$BUTLER_HOME/memory/notes"
printf 'Ana Ruiz, accountant.\nPrefers email.\n' > "$BUTLER_HOME/memory/notes/ana.md"
printf 'Email Ana' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/ana.md\"}"}},{"id":"c2","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/bob.md\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
model-requests messages 2
```

Salida esperada:

```text
queued e1
run s1 e1: nothing to send
request 2: 5 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nEmail Ana"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/ana.md\"}"}},{"id":"c2","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/bob.md\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Ana Ruiz, accountant.\nPrefers email.\n"}
  {"role":"tool","tool_call_id":"c2","content":"error: no such memory file: notes/bob.md"}
```

## Pistas de implementación

- Valida la ruta como texto antes de unirla con el directorio de memoria: así ninguna ruta sale de `BUTLER_HOME/memory/`.
- Lee `instructions.md` e `index.md` al empezar la ejecución, no en cada petición: si el modelo actualiza el índice, el cambio se verá en la ejecución siguiente.
- Para crear carpetas usa [creación recursiva](ref:mkdir "Python: os.makedirs(..., exist_ok=True) · TypeScript: fs.mkdirSync(..., { recursive: true })").

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/memory.sh` y ejecuta `sh harness/run.sh < /tmp/memory.sh`. Escribe también un `instructions.md` y revisa la sección con `model-requests system 1`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `loads-instructions-and-index` muestra las secciones al revés: primero las instrucciones, después el índice.
- `loads-instructions-and-index` deja líneas vacías al final de una sección: quita los saltos finales del contenido.
- `omits-missing-or-empty-files` muestra `## Instructions` vacío: un archivo que solo tiene saltos de línea cuenta como vacío.
- `rejects-paths-outside-memory` lee `../policy.json`: valida los componentes de la ruta antes de abrir nada.
- `next-run-sees-new-memory` muestra el índice nuevo en la petición 1: arma el prompt al empezar la ejecución.
- `memory-writes-are-immediate` no encuentra el archivo: la memoria se escribe en el momento, no al confirmar.

## Criterios de aceptación

- Carga `instructions.md` e `index.md` en el prompt de sistema.
- Omite las secciones de archivos ausentes o vacíos.
- Declara `memory_read` y `memory_write` con su JSON Schema.
- `memory_read` devuelve el archivo o un error si no existe.
- `memory_write` crea o reemplaza archivos y sus carpetas.
- Rechaza rutas absolutas, vacías o que salen de la memoria.
- El agente no puede reescribir `instructions.md`.
- La siguiente ejecución carga el índice actualizado.
- La memoria escrita se conserva aunque la ejecución falle.
