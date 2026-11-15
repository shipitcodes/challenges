# {{project_name}}

Starter de Shipcode para construir un **trazador de rayos** con {{track_slug}}.

## Qué construyes

Un renderizador que lee una escena en texto por la entrada estándar y escribe
en stdout resultados numéricos (vectores, rayos, impactos) e imágenes PPM
(P3). Cada etapa añade comandos al mismo lenguaje de escena; las guías
definen el formato exacto de cada uno.

## Punto de entrada

- `main.cpp`: ya lee stdin, separa líneas y palabras, ignora líneas vacías y
  comentarios (`#`), acumula la salida y escribe los errores como
  `error: line N: <mensaje>` en stderr con código 1 (sin nada en stdout).
- Implementa los comandos en `execute`. Puedes crear tus propios encabezados
  (`.h`/`.hpp`) junto a `main.cpp` e incluirlos con `#include "vec3.h"`.

## Requisitos

- Un compilador C++20 disponible como `c++` (por ejemplo GCC 13 o un Clang
  reciente).
- Solo la biblioteca estándar. No uses bibliotecas externas de gráficos ni
  de matemáticas.

## Compilar y ejecutar

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -ffp-contract=off -Wall -Wextra -o .shipcode/app main.cpp
printf 'add 1 2 3 4 5 6\n' | ./.shipcode/app
```

`-ffp-contract=off` es obligatorio: impide que el compilador fusione una
multiplicación y una suma en una sola instrucción (FMA), lo que cambiaría el
redondeo y, por tanto, los números y los píxeles esperados. No lo quites ni
añadas `-ffast-math`.

Para ver una imagen, guarda la salida de una escena con `render` y ábrela con
cualquier visor que acepte PPM (por ejemplo GIMP o la vista previa de macOS):

```sh
printf 'image 32 24\ngradient\n' | ./.shipcode/app > prueba.ppm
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

- `main.cpp` already reads stdin, splits lines and words, skips blank lines
  and comments (`#`), buffers the output, and writes errors as
  `error: line N: <message>` to stderr with exit code 1 (nothing on stdout).
- Implement the commands in `execute`. You can add your own headers
  (`.h`/`.hpp`) next to `main.cpp` and include them with `#include "vec3.h"`.

## Requirements

- A C++20 compiler available as `c++` (for example GCC 13 or a recent
  Clang).
- Standard library only. Do not use external graphics or math libraries.

## Build and run

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -ffp-contract=off -Wall -Wextra -o .shipcode/app main.cpp
printf 'add 1 2 3 4 5 6\n' | ./.shipcode/app
```

`-ffp-contract=off` is required: it stops the compiler from fusing a multiply
and an add into one instruction (FMA), which would change rounding and
therefore the expected numbers and pixels. Do not remove it or add
`-ffast-math`.

To look at an image, save the output of a scene that uses `render` and open
it with any viewer that accepts PPM (for example GIMP or macOS Preview):

```sh
printf 'image 32 24\ngradient\n' | ./.shipcode/app > test.ppm
```

## Test and submit

- `shipcode test` runs the tests for your current stage and every earlier
  stage in the Shipcode sandbox.
- `shipcode submit` records your progress once they pass.

The starter fails on purpose at first: every command answers
`error: line 1: implementa el comando 'add'` and exits with code 1. There is
no test harness: tests send the scene on stdin and compare stdout byte by
byte.
