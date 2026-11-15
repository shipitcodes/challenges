# {{project_name}}

Starter de Shipcode para construir un parser de JSON desde cero con Java.

## Qué construyes

Un programa que lee **un documento JSON por stdin**, lo convierte en tus propias estructuras de datos y escribe su **forma canónica** en stdout, seguida de un salto de línea, con código de salida 0. Si el documento es inválido, stdout queda vacío, stderr recibe una línea `error: <mensaje>` y el código de salida es 1. Las guías de cada etapa definen la forma canónica y los mensajes exactos.

## Archivos

- `src/Main.java`: punto de entrada. Lee stdin, llama a `parse` y a `canonical`, y escribe la salida o el error en UTF-8. Ahí implementas el proyecto; puedes crear más clases en `src/`.
- `shipcode.yml`: los comandos que ejecuta Shipcode desde la raíz del proyecto.

## Requisitos

JDK 21 (`java` y `javac`). Linux o macOS con `sh`.

## Construir y ejecutar

Compila después de cada cambio:

```sh
mkdir -p .shipcode/build && javac -encoding UTF-8 -d .shipcode/build src/*.java
```

Ejecuta:

```sh
java -cp .shipcode/build Main
```

Para probar un documento:

```sh
printf '%s' '{"b": 1, "a": [true, null]}' | java -cp .shipcode/build Main; echo "exit=$?"
```

El starter escribe stdout y stderr como bytes UTF-8. Consérvalo así: `System.out.println` usa la codificación del sistema, que en un entorno sin configuración regional puede convertir `é` o `🚀` en `?`.

## Pruebas

- `shipcode test` ejecuta en la nube las pruebas de la etapa actual y de las que ya completaste.
- `shipcode submit` registra tu avance cuando pasan.

El starter está incompleto a propósito: `parse` y `canonical` fallan con `implementa ...`, así que al principio todas las pruebas fallan con `error: implementa parse`.

## Bibliotecas

No uses una biblioteca JSON ni ninguna otra biblioteca JSON, ni para leer ni para escribir: el parser y la impresora canónica son el proyecto. Puedes usar el resto de la biblioteca estándar.

---

# {{project_name}} (English)

Shipcode starter for building a JSON parser from scratch with Java.

## What you build

A program that reads **one JSON document from stdin**, turns it into your own data structures and writes its **canonical form** to stdout, followed by a newline, with exit code 0. If the document is invalid, stdout stays empty, stderr receives one `error: <message>` line and the exit code is 1. Each stage's guide defines the canonical form and the exact messages.

## Files

- `src/Main.java`: entry point. It reads stdin, calls `parse` and `canonical`, and writes the output or the error as UTF-8. Implement the project there; you may add more classes in `src/`.
- `shipcode.yml`: the commands Shipcode runs from the project root.

## Requirements

JDK 21 (`java` and `javac`). Linux or macOS with `sh`.

## Build and run

Build after every change:

```sh
mkdir -p .shipcode/build && javac -encoding UTF-8 -d .shipcode/build src/*.java
```

Run:

```sh
java -cp .shipcode/build Main
```

To try one document:

```sh
printf '%s' '{"b": 1, "a": [true, null]}' | java -cp .shipcode/build Main; echo "exit=$?"
```

The starter writes stdout and stderr as UTF-8 bytes. Keep it that way: `System.out.println` uses the system encoding, which in an environment without a locale can turn `é` or `🚀` into `?`.

## Tests

- `shipcode test` runs, in the cloud, the tests of the current stage and of the stages you already completed.
- `shipcode submit` records your progress once they pass.

The starter is unfinished on purpose: `parse` and `canonical` fail with `implementa ...`, so at first every test fails with `error: implementa parse`.

## Libraries

Do not use a JSON library or any other JSON library, neither to read nor to write: the parser and the canonical printer are the project. You may use the rest of the standard library.
