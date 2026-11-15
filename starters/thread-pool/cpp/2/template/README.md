# {{project_name}}

Starter de Shipcode para construir **thread-pool** con {{track_slug}}. English below.

## Qué construyes

Un pool de hilos reutilizable y un pequeño intérprete que lo pone a prueba. Tu
programa lee por la entrada estándar un **guion de tareas** (una instrucción por
línea), ejecuta cada tarea en hilos de trabajo reales y escribe en stdout un
reporte determinista ordenado por id de tarea:

```sh
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
```

```text
task 1 ok 55
task 2 ok 6765
summary ok=2 error=0 panic=0 rejected=0 cancelled=0
```

Cada etapa amplía el guion (compuertas, instantáneas, cola acotada, errores,
apagado, robo de trabajo). El formato exacto está en la guía de cada etapa.

## Archivos

- `main.cpp`: el conductor. Lee el guion, lo valida completo y ejecuta sus
  comandos en orden. Ya imprime `error: ...` y termina con código 1 cuando
  `run` lanza `std::invalid_argument`.
- `pool.hpp`: tu pool (trabajadores, colas, sincronización). Mantenlo
  independiente del formato del guion. Si prefieres separar la implementación
  en `pool.cpp`, añádelo al comando `build` de `shipcode.yml`.
- `shipcode.yml`: comandos `build` y `run` que usa Shipcode.

## Requisitos

- Un compilador de C++20 disponible como `c++` (las pruebas usan g++ 13; clang
  también sirve).
- Linux o macOS.

## Compilar y probar un guion

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -pthread -Wall -Wextra -ffp-contract=off -o .shipcode/app main.cpp
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

Para reproducir una prueba, guarda su entrada en un archivo y pásala por stdin:
`./.shipcode/app < escenario.txt`. No hay arnés: las pruebas envían el guion
directamente a tu programa y comparan stdout byte a byte y el código de salida.

Para cazar carreras de datos en local, compila una variante aparte con
ThreadSanitizer (no cambies el `build` de `shipcode.yml`):

```sh
c++ -std=c++20 -g -O1 -pthread -fsanitize=thread -o .shipcode/app-tsan main.cpp
./.shipcode/app-tsan < escenario.txt
```

Si aborta al arrancar con `unexpected memory mapping`, ejecútala como
`setarch -R ./.shipcode/app-tsan < escenario.txt`.

## Probar y enviar

```sh
shipcode test
shipcode submit
```

`shipcode test` vuelve a ejecutar también las pruebas de las etapas que ya
completaste. Si una prueba termina por **tiempo agotado**, casi siempre es un
bloqueo mutuo (deadlock): hay hilos esperando algo que nunca ocurrirá.

## Bibliotecas permitidas

Solo la biblioteca estándar de C++20: `std::thread`, `std::mutex`,
`std::condition_variable`, `std::unique_lock`, `std::function` y los
contenedores estándar. Las colas de tareas las construyes tú con `std::mutex` y
`std::condition_variable`: no uses `std::async` ni bibliotecas de pools para
ellas. Las pruebas no pueden distinguirlo, pero es exactamente lo que este
proyecto enseña.

## Fallo inicial esperado

El starter compila y responde a cualquier guion con
`error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`
en stderr, stdout vacío y código 1. Por eso todas las pruebas fallan al inicio.

---

# {{project_name}} (English)

Shipcode starter to build **thread-pool** with {{track_slug}}.

## What you build

A reusable thread pool and a small interpreter that puts it to work. Your
program reads a **job script** from standard input (one instruction per line),
runs every task on real worker threads and writes a deterministic report to
stdout, sorted by task id:

```sh
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
```

```text
task 1 ok 55
task 2 ok 6765
summary ok=2 error=0 panic=0 rejected=0 cancelled=0
```

Each stage extends the script (gates, snapshots, a bounded queue, errors,
shutdown, work stealing). The exact format is in each stage guide.

## Files

- `main.cpp`: the driver. It reads the script, validates all of it and runs
  its commands in order. It already prints `error: ...` and exits with code 1
  when `run` throws `std::invalid_argument`.
- `pool.hpp`: your pool (workers, queues, synchronization). Keep it
  independent of the script format. If you prefer a separate `pool.cpp`, add
  it to the `build` command in `shipcode.yml`.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

## Requirements

- A C++20 compiler available as `c++` (the tests use g++ 13; clang works too).
- Linux or macOS.

## Build and try a script

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -pthread -Wall -Wextra -ffp-contract=off -o .shipcode/app main.cpp
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

To reproduce a test, save its input to a file and pipe it in:
`./.shipcode/app < scenario.txt`. There is no harness: the tests send the
script straight to your program and compare stdout byte for byte, plus the
exit code.

To hunt data races locally, build a separate binary with ThreadSanitizer
(do not change the `build` command in `shipcode.yml`):

```sh
c++ -std=c++20 -g -O1 -pthread -fsanitize=thread -o .shipcode/app-tsan main.cpp
./.shipcode/app-tsan < scenario.txt
```

If it aborts at start-up with `unexpected memory mapping`, run it as
`setarch -R ./.shipcode/app-tsan < scenario.txt`.

## Test and submit

```sh
shipcode test
shipcode submit
```

`shipcode test` also re-runs the tests of the stages you already completed. If
a test ends with a **timeout**, it is almost always a deadlock: some threads are
waiting for something that will never happen.

## Allowed libraries

Only the C++20 standard library: `std::thread`, `std::mutex`,
`std::condition_variable`, `std::unique_lock`, `std::function` and the standard
containers. You build the task queues yourself with `std::mutex` and
`std::condition_variable`: do not use `std::async` or pool libraries for them.
The tests cannot tell the difference, but it is exactly what this project
teaches.

## Expected initial failure

The starter compiles and answers any script with
`error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`
on stderr, empty stdout and exit code 1. That is why every test fails at first.
