# {{project_name}}

Starter de Shipcode para el proyecto **sqlite-reader** con {{track_slug}}. Construyes `mysqlite`, un lector de archivos SQLite 3 escrito desde cero, sin bibliotecas de SQLite.

## Qué construyes

```text
mysqlite <archivo-de-base-de-datos> <comando>
```

`<comando>` es un solo argumento. Las etapas agregan, en este orden:

| Comando                                   | Etapa                      |
| ----------------------------------------- | -------------------------- |
| `.dbinfo`                                 | Cabecera de la base de datos |
| `.page N`                                 | Acceso a páginas           |
| `.cells N`                                | Varints y celdas           |
| `.records N`                              | Formato de registro        |
| `.tables`, `.schema`                      | La tabla sqlite_schema     |
| `SELECT COUNT(*) FROM t`                  | B-trees de varias páginas  |
| `SELECT *` y `SELECT a, b FROM t`         | Parser de SELECT           |
| `... WHERE columna = literal`             | Escaneo y filtro           |
| (uso de índices)                          | B-tree de índice           |
| `EXPLAIN QUERY PLAN ...`, búsqueda por rowid | Plan de consulta        |

La salida va a stdout, una línea por resultado. Ante cualquier error, el programa escribe `error: <mensaje>` en stderr, nada en stdout, y termina con código 1. Cada guía define el formato exacto.

## Punto de entrada

`src/Main.java` (puedes agregar más archivos `.java` en `src/`; el build compila `src/*.java`). Ya lee los argumentos, carga el archivo en memoria, informa `error: usage: …`, `error: cannot open …` y `error: unknown command: …`, y llama a una función por comando. Cada función termina por ahora con `error: implementa …`.

El arnés fija `LC_ALL=C`; con ese locale Java escribiría `?` en lugar de los caracteres no ASCII. Por eso el starter escribe la salida como bytes UTF-8: conserva esa parte de `main`.

## Requisitos

- Java 17 o posterior (`javac` y `java`).
- `sh`, `dd` y `mktemp`, incluidos en Linux y macOS: los usan el arnés y los escenarios de prueba.
- Opcional: la CLI `sqlite3` o Python para crear bases de práctica. Tu programa no los usa.

## Compilar y ejecutar

```sh
mkdir -p .shipcode/build && javac -d .shipcode/build src/*.java
sqlite3 demo.db "PRAGMA page_size=1024; CREATE TABLE t(x); INSERT INTO t VALUES (1);"
java -cp .shipcode/build Main demo.db .dbinfo
```

## Probar un escenario

Cada prueba envía por stdin un escenario: un script `sh` que escribe una base con `printf` y ejecuta `mysqlite`. El arnés lo corre en un directorio temporal con tu programa en el `PATH`. Desde la raíz del proyecto y después del build:

```sh
printf 'mysqlite %s/demo.db .dbinfo\n' "$PWD" | sh harness/run.sh
```

Para repetir una prueba, copia su escenario a `escenario.sh` y ejecuta `sh harness/run.sh < escenario.sh`. Para quedarte con la base del escenario y examinarla:

```sh
mkdir -p pruebas && sed '/^mysqlite/d' escenario.sh > pruebas/fixture.sh && (cd pruebas && sh fixture.sh)
```

## Pruebas y entrega

- `shipcode test` ejecuta en la nube las pruebas de la etapa actual y las de las etapas anteriores.
- `shipcode submit` registra el resultado cuando pasan.

## El arnés

`harness/run.sh` es infraestructura de pruebas, igual en todos los lenguajes: crea un directorio temporal vacío, pone `mysqlite` en el `PATH`, fija `LC_ALL=C`, `TZ=UTC` y `HOME`, ejecuta el escenario con `sh -e` y lo borra al terminar. `shipcode.yml` lo usa como comando `run`. **No lo modifiques**: las pruebas dependen de su comportamiento.

## Bibliotecas permitidas

Solo la biblioteca estándar. No uses JDBC ni drivers como `sqlite-jdbc`: el objetivo es decodificar tú el formato.

## Fallo inicial esperado

Recién creado, el proyecto falla todas las pruebas que esperan una salida, por ejemplo con `error: implementa .dbinfo` y código 1. Es intencional: empieza por la guía de la primera etapa.

---

# English

Shipcode starter for the **sqlite-reader** project in {{track_slug}}. You build `mysqlite`, a SQLite 3 file reader written from scratch, without SQLite libraries.

## What you build

```text
mysqlite <database-file> <command>
```

`<command>` is a single argument. Stages add, in this order:

| Command                                   | Stage                    |
| ----------------------------------------- | ------------------------ |
| `.dbinfo`                                 | Database header          |
| `.page N`                                 | Page access              |
| `.cells N`                                | Varints and cells        |
| `.records N`                              | Record format            |
| `.tables`, `.schema`                      | The sqlite_schema table  |
| `SELECT COUNT(*) FROM t`                  | Multi-page B-trees       |
| `SELECT *` and `SELECT a, b FROM t`       | SELECT parser            |
| `... WHERE column = literal`              | Scan and filter          |
| (using indexes)                           | Index B-tree             |
| `EXPLAIN QUERY PLAN ...`, rowid lookup    | Query plan               |

Output goes to stdout, one line per result. On any error, the program writes `error: <message>` to stderr, nothing to stdout, and exits with code 1. Each guide defines the exact format.

## Entry point

`src/Main.java` (you may add more `.java` files under `src/`; the build compiles `src/*.java`). It already reads the arguments, loads the file into memory, reports `error: usage: …`, `error: cannot open …` and `error: unknown command: …`, and calls one function per command. For now each function fails with `error: implementa …`.

The harness sets `LC_ALL=C`; under that locale Java would print `?` instead of non-ASCII characters. That is why the starter writes the output as UTF-8 bytes: keep that part of `main`.

## Requirements

- Java 17 or later (`javac` and `java`).
- `sh`, `dd` and `mktemp`, included in Linux and macOS: the harness and the test scenarios use them.
- Optional: the `sqlite3` CLI or Python to create practice databases. Your program does not use them.

## Build and run

```sh
mkdir -p .shipcode/build && javac -d .shipcode/build src/*.java
sqlite3 demo.db "PRAGMA page_size=1024; CREATE TABLE t(x); INSERT INTO t VALUES (1);"
java -cp .shipcode/build Main demo.db .dbinfo
```

## Run a scenario

Each test sends a scenario on stdin: an `sh` script that writes a database with `printf` and runs `mysqlite`. The harness runs it in a temporary directory with your program on `PATH`. From the project root and after building:

```sh
printf 'mysqlite %s/demo.db .dbinfo\n' "$PWD" | sh harness/run.sh
```

To repeat a test, copy its scenario into `scenario.sh` and run `sh harness/run.sh < scenario.sh`. To keep the scenario's database and inspect it:

```sh
mkdir -p scratch && sed '/^mysqlite/d' scenario.sh > scratch/fixture.sh && (cd scratch && sh fixture.sh)
```

## Tests and submission

- `shipcode test` runs the current stage's tests and those of earlier stages in the cloud.
- `shipcode submit` records the result once they pass.

## The harness

`harness/run.sh` is test infrastructure, identical across languages: it creates an empty temporary directory, puts `mysqlite` on `PATH`, sets `LC_ALL=C`, `TZ=UTC` and `HOME`, runs the scenario with `sh -e`, and deletes the directory afterwards. `shipcode.yml` uses it as the `run` command. **Do not modify it**: the tests rely on its behavior.

## Allowed libraries

Standard library only. Do not use JDBC or drivers such as `sqlite-jdbc`: the goal is to decode the format yourself.

## Expected initial failure

Freshly created, the project fails every test that expects output, for example with `error: implementa .dbinfo` and exit code 1. This is intentional: start with the first stage's guide.
