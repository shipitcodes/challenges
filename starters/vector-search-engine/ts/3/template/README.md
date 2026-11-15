# {{project_name}}

Starter de Shipcode para construir **vector-search-engine** con {{track_slug}}: un buscador vectorial con almacén de vectores, búsqueda exacta con filtros y un índice HNSW reproducible que responde consultas aproximadas y mide su recall.

## Qué hace tu programa

Lee por stdin una sesión de comandos en formato JSON Lines (un objeto JSON con un campo `op` por línea) y escribe en stdout una respuesta por comando, en el mismo orden. Los errores de un comando se responden como `error <mensaje>` en stdout y la sesión continúa; al terminar la entrada el programa sale con código 0. Cada etapa agrega comandos; su guía define el formato exacto.

## Requisitos

Node.js 22.18 o posterior (ejecuta TypeScript directamente, sin compilar ni instalar dependencias). Las pruebas corren en Linux.

Node ejecuta el archivo quitando los tipos: usa solo sintaxis de TypeScript que se pueda borrar (sin `enum`, `namespace` ni propiedades en parámetros del constructor).

## Punto de entrada

`src/index.ts` lee stdin, ignora las líneas vacías y llama a `execute(line)` con cada comando. `execute` todavía no está implementada: ahí empieza tu trabajo. Puedes crear más archivos si lo necesitas.

## Ejecuta una sesión local

```sh
printf '%s\n' \
  '{"op":"upsert","id":"a","vector":[1,2,3]}' \
  '{"op":"get","id":"a"}' \
  '{"op":"stats"}' > session.jsonl
node src/index.ts < session.jsonl
```

Al principio el programa escribe `error: implementa los comandos de la etapa actual…` en stderr y sale con código 1: el starter falla a propósito y las pruebas fallan hasta que implementes la etapa. Cuando completes la primera etapa, la sesión debe imprimir:

```text
inserted a
vector a 1 2 3
stats vectors=1 dimension=3
```

## Pruebas y entrega

- `shipcode test` ejecuta en la nube las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra tu resultado cuando pasan.

No hay arnés de pruebas: cada prueba envía una sesión por stdin y compara stdout byte por byte y el código de salida.

## Bibliotecas permitidas

Solo la biblioteca estándar: `JSON.parse`, `BigInt`, `Math.sqrt`, `Number.prototype.toFixed` y los arreglos y mapas de JavaScript. No hay montículo en la biblioteca estándar: escribe el tuyo.

---

## English

Shipcode starter for building **vector-search-engine** with {{track_slug}}: a vector search engine with a vector store, exact search with filters, and a reproducible HNSW index that answers approximate queries and measures its recall.

### What your program does

It reads a JSON Lines command session from stdin (one JSON object with an `op` field per line) and writes one answer per command to stdout, in the same order. Command errors are answered as `error <message>` on stdout and the session continues; when the input ends the program exits with code 0. Each stage adds commands; its guide defines the exact format.

### Requirements

Node.js 22.18 or later (runs TypeScript directly, with no compile step or dependencies). Tests run on Linux.

Node runs the file by stripping types: use only erasable TypeScript syntax (no `enum`, `namespace`, or constructor parameter properties).

### Entry point

`src/index.ts` reads stdin, skips empty lines, and calls `execute(line)` for each command. `execute` is not implemented yet: that is where your work begins. You may add more files if you need them.

### Run a session locally

```sh
printf '%s\n' \
  '{"op":"upsert","id":"a","vector":[1,2,3]}' \
  '{"op":"get","id":"a"}' \
  '{"op":"stats"}' > session.jsonl
node src/index.ts < session.jsonl
```

At first the program writes `error: implementa los comandos de la etapa actual…` to stderr and exits with code 1: the starter fails on purpose and the tests fail until you implement the stage. Once the first stage is done, the session must print:

```text
inserted a
vector a 1 2 3
stats vectors=1 dimension=3
```

### Testing and submitting

- `shipcode test` runs the current stage's tests and every earlier stage's tests in the cloud.
- `shipcode submit` records your result once they pass.

There is no test harness: each test sends a session through stdin and compares stdout byte for byte and the exit code.

### Allowed libraries

Standard library only: `JSON.parse`, `BigInt`, `Math.sqrt`, `Number.prototype.toFixed`, and JavaScript arrays and maps. There is no heap in the standard library: write your own.
