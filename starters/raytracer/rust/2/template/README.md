# {{project_name}}

Starter de Shipcode para construir un **trazador de rayos** con {{track_slug}}.

## Qué construyes

Un renderizador que lee una escena en texto por la entrada estándar y escribe
en stdout resultados numéricos (vectores, rayos, impactos) e imágenes PPM
(P3). Cada etapa añade comandos al mismo lenguaje de escena; las guías
definen el formato exacto de cada uno.

## Punto de entrada

- `src/main.rs`: ya lee stdin, separa líneas y palabras, ignora líneas vacías
  y comentarios (`#`), acumula la salida y escribe los errores como
  `error: line N: <mensaje>` en stderr con código 1 (sin nada en stdout).
- Implementa los comandos en `execute`. Puedes crear módulos en `src/`
  (por ejemplo `src/vec3.rs`) y declararlos con `mod vec3;` en `main.rs`.

## Requisitos

- `rustc` 1.88 o más reciente. No se usa Cargo: el proyecto compila con
  `rustc` directamente.
- Solo la biblioteca estándar (sin crates).

## Compilar y ejecutar

```sh
mkdir -p .shipcode && rustc --edition 2021 -C opt-level=3 -o .shipcode/app src/main.rs
printf 'add 1 2 3 4 5 6\n' | ./.shipcode/app
```

`-C opt-level=3` hace que los renders sean decenas de veces más rápidos que
una compilación de depuración. Rust no fusiona multiplicaciones y sumas por
su cuenta, así que el redondeo coincide con el de las pruebas. No uses
`mul_add`: cambiaría el redondeo.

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

- `src/main.rs` already reads stdin, splits lines and words, skips blank
  lines and comments (`#`), buffers the output, and writes errors as
  `error: line N: <message>` to stderr with exit code 1 (nothing on stdout).
- Implement the commands in `execute`. You can add modules in `src/` (for
  example `src/vec3.rs`) and declare them with `mod vec3;` in `main.rs`.

## Requirements

- `rustc` 1.88 or newer. Cargo is not used: the project builds with `rustc`
  directly.
- Standard library only (no crates).

## Build and run

```sh
mkdir -p .shipcode && rustc --edition 2021 -C opt-level=3 -o .shipcode/app src/main.rs
printf 'add 1 2 3 4 5 6\n' | ./.shipcode/app
```

`-C opt-level=3` makes renders tens of times faster than a debug build. Rust
never fuses multiplies and adds on its own, so rounding matches the tests.
Do not use `mul_add`: it would change rounding.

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
