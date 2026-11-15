# {{project_name}}

Starter de Shipcode para construir un parser de JSON desde cero con TypeScript.

## Qué construyes

Un programa que lee **un documento JSON por stdin**, lo convierte en tus propias estructuras de datos y escribe su **forma canónica** en stdout, seguida de un salto de línea, con código de salida 0. Si el documento es inválido, stdout queda vacío, stderr recibe una línea `error: <mensaje>` y el código de salida es 1. Las guías de cada etapa definen la forma canónica y los mensajes exactos.

## Archivos

- `src/index.ts`: punto de entrada. Lee stdin, llama a `parse` y a `canonical`, y escribe la salida o el error. Ahí implementas el proyecto; puedes crear más archivos en `src/` e importarlos con su extensión `.ts`.
- `package.json` y `tsconfig.json`: solo para revisar tipos con `npm run typecheck`; no hacen falta para ejecutar.
- `shipcode.yml`: los comandos que ejecuta Shipcode desde la raíz del proyecto.

## Requisitos

Node.js 22.18 o posterior, que ejecuta TypeScript directamente. Linux o macOS con `sh`.

## Construir y ejecutar

No hay paso de compilación.

Ejecuta:

```sh
node src/index.ts
```

Para probar un documento:

```sh
printf '%s' '{"b": 1, "a": [true, null]}' | node src/index.ts; echo "exit=$?"
```

Node ejecuta TypeScript quitando los tipos, así que usa solo sintaxis que se pueda borrar: nada de `enum`, `namespace` ni propiedades en parámetros del constructor. Si quieres revisar tipos, ejecuta `npm install` y `npm run typecheck`; esas dependencias son opcionales y no se usan en las pruebas.

## Pruebas

- `shipcode test` ejecuta en la nube las pruebas de la etapa actual y de las que ya completaste.
- `shipcode submit` registra tu avance cuando pasan.

El starter está incompleto a propósito: `parse` y `canonical` fallan con `implementa ...`, así que al principio todas las pruebas fallan con `error: implementa parse`.

## Bibliotecas

No uses `JSON.parse` ni `JSON.stringify` ni ninguna otra biblioteca JSON, ni para leer ni para escribir: el parser y la impresora canónica son el proyecto. Puedes usar el resto de la biblioteca estándar.

---

# {{project_name}} (English)

Shipcode starter for building a JSON parser from scratch with TypeScript.

## What you build

A program that reads **one JSON document from stdin**, turns it into your own data structures and writes its **canonical form** to stdout, followed by a newline, with exit code 0. If the document is invalid, stdout stays empty, stderr receives one `error: <message>` line and the exit code is 1. Each stage's guide defines the canonical form and the exact messages.

## Files

- `src/index.ts`: entry point. It reads stdin, calls `parse` and `canonical`, and writes the output or the error. Implement the project there; you may add more files in `src/` and import them with their `.ts` extension.
- `package.json` and `tsconfig.json`: only for type checking with `npm run typecheck`; they are not needed to run.
- `shipcode.yml`: the commands Shipcode runs from the project root.

## Requirements

Node.js 22.18 or later, which runs TypeScript directly. Linux or macOS with `sh`.

## Build and run

There is no build step.

Run:

```sh
node src/index.ts
```

To try one document:

```sh
printf '%s' '{"b": 1, "a": [true, null]}' | node src/index.ts; echo "exit=$?"
```

Node runs TypeScript by stripping the types, so use only erasable syntax: no `enum`, `namespace` or constructor parameter properties. To check types, run `npm install` and `npm run typecheck`; those dependencies are optional and are not used by the tests.

## Tests

- `shipcode test` runs, in the cloud, the tests of the current stage and of the stages you already completed.
- `shipcode submit` records your progress once they pass.

The starter is unfinished on purpose: `parse` and `canonical` fail with `implementa ...`, so at first every test fails with `error: implementa parse`.

## Libraries

Do not use `JSON.parse` or `JSON.stringify` or any other JSON library, neither to read nor to write: the parser and the canonical printer are the project. You may use the rest of the standard library.
