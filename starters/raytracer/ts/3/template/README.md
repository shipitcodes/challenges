# {{project_name}}

Starter de Shipcode para construir un **trazador de rayos** con {{track_slug}}.

## Qué construyes

Un renderizador que lee una escena en texto por la entrada estándar y escribe
en stdout resultados numéricos (vectores, rayos, impactos) e imágenes PPM
(P3). Cada etapa añade comandos al mismo lenguaje de escena; las guías
definen el formato exacto de cada uno.

## Punto de entrada

- `src/index.ts`: ya lee stdin, separa líneas y palabras, ignora líneas
  vacías y comentarios (`#`), acumula la salida y escribe los errores como
  `error: line N: <mensaje>` en stderr con código 1 (sin nada en stdout).
- Implementa los comandos en `execute`. Puedes crear más archivos en `src/`
  e importarlos con su extensión: `import { add } from "./vec3.ts";`.

## Requisitos

- Node.js 22.18 o más reciente. Node ejecuta TypeScript directamente
  quitando los tipos, sin compilar: usa solo sintaxis que se pueda borrar
  (tipos, interfaces, `type`), no `enum`, `namespace` ni propiedades en los
  parámetros del constructor.
- Solo la biblioteca estándar de Node (sin dependencias de npm).

## Ejecutar

```sh
printf 'add 1 2 3 4 5 6\n' | node src/index.ts
```

No hace falta un paso de compilación. Los números de JavaScript ya son
dobles IEEE-754 y nunca se fusionan multiplicaciones con sumas, así que el
redondeo coincide con el de las pruebas.

Para ver una imagen, guarda la salida de una escena con `render` y ábrela con
cualquier visor que acepte PPM (por ejemplo GIMP o la vista previa de macOS):

```sh
printf 'image 32 24\ngradient\n' | node src/index.ts > prueba.ppm
```

## Probar y enviar

- `shipcode test` ejecuta las pruebas de tu etapa actual y de todas las
  anteriores en el sandbox de Shipcode.
- `shipcode submit` registra tu avance cuando pasan.

Al principio la plantilla falla a propósito: cualquier comando responde
`error: line 1: implementa el comando 'add'` y sale con código 1. No hay
arnés de pruebas: las pruebas envían la escena por stdin y comparan stdout
byte por byte.

---

# {{project_name}} (English)

Shipcode starter for building a **ray tracer** with {{track_slug}}.

## What you build

A renderer that reads a text scene from standard input and writes numeric
results (vectors, rays, hits) and PPM (P3) images to stdout. Every stage adds
commands to the same scene language; the guides define the exact format of
each one.

## Entry point

- `src/index.ts` already reads stdin, splits lines and words, skips blank
  lines and comments (`#`), buffers the output, and writes errors as
  `error: line N: <message>` to stderr with exit code 1 (nothing on stdout).
- Implement the commands in `execute`. You can add more files in `src/` and
  import them with their extension: `import { add } from "./vec3.ts";`.

## Requirements

- Node.js 22.18 or newer. Node runs TypeScript directly by stripping the
  types, without compiling: use only erasable syntax (types, interfaces,
  `type`), not `enum`, `namespace`, or constructor parameter properties.
- Node's standard library only (no npm dependencies).

## Run

```sh
printf 'add 1 2 3 4 5 6\n' | node src/index.ts
```

No build step is needed. JavaScript numbers are already IEEE-754 doubles and
multiplies are never fused with adds, so rounding matches the tests.

To look at an image, save the output of a scene that uses `render` and open
it with any viewer that accepts PPM (for example GIMP or macOS Preview):

```sh
printf 'image 32 24\ngradient\n' | node src/index.ts > test.ppm
```

## Test and submit

- `shipcode test` runs the tests for your current stage and every earlier
  stage in the Shipcode sandbox.
- `shipcode submit` records your progress once they pass.

The starter fails on purpose at first: every command answers
`error: line 1: implementa el comando 'add'` and exits with code 1. There is
no test harness: tests send the scene on stdin and compare stdout byte by
byte.
