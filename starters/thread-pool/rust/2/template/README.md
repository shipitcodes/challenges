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

- `src/main.rs`: el conductor. Lee el guion, lo valida completo y ejecuta sus
  comandos en orden. Ya imprime `error: ...` y termina con código 1 cuando
  `run` devuelve `Err`.
- `src/pool.rs`: tu pool (trabajadores, colas, sincronización). Mantenlo
  independiente del formato del guion.
- `shipcode.yml`: comandos `build` y `run` que usa Shipcode.

## Requisitos

- `rustc` (Rust estable; las pruebas usan Rust 1.88). No se usa Cargo: el build
  compila `src/main.rs` directamente, así que no hay crates.
- Linux o macOS.

## Compilar y probar un guion

```sh
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

Para reproducir una prueba, guarda su entrada en un archivo y pásala por stdin:
`./.shipcode/app < escenario.txt`. No hay arnés: las pruebas envían el guion
directamente a tu programa y comparan stdout byte a byte y el código de salida.

## Probar y enviar

```sh
shipcode test
shipcode submit
```

`shipcode test` vuelve a ejecutar también las pruebas de las etapas que ya
completaste. Si una prueba termina por **tiempo agotado**, casi siempre es un
bloqueo mutuo (deadlock): hay hilos esperando algo que nunca ocurrirá.

## Bibliotecas permitidas

Solo la biblioteca estándar: `std::thread`, `std::sync::{Arc, Mutex, Condvar}`,
`std::panic::catch_unwind` y las colecciones de `std::collections`. Las colas de
tareas las construyes tú con `Mutex` y `Condvar`: no uses `std::sync::mpsc` ni
pools ya hechos para ellas. Las pruebas no pueden distinguirlo, pero es
exactamente lo que este proyecto enseña.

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

- `src/main.rs`: the driver. It reads the script, validates all of it and runs
  its commands in order. It already prints `error: ...` and exits with code 1
  when `run` returns `Err`.
- `src/pool.rs`: your pool (workers, queues, synchronization). Keep it
  independent of the script format.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

## Requirements

- `rustc` (stable Rust; the tests use Rust 1.88). Cargo is not used: the build
  compiles `src/main.rs` directly, so there are no crates.
- Linux or macOS.

## Build and try a script

```sh
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

To reproduce a test, save its input to a file and pipe it in:
`./.shipcode/app < scenario.txt`. There is no harness: the tests send the
script straight to your program and compare stdout byte for byte, plus the
exit code.

## Test and submit

```sh
shipcode test
shipcode submit
```

`shipcode test` also re-runs the tests of the stages you already completed. If
a test ends with a **timeout**, it is almost always a deadlock: some threads are
waiting for something that will never happen.

## Allowed libraries

Only the standard library: `std::thread`, `std::sync::{Arc, Mutex, Condvar}`,
`std::panic::catch_unwind` and the collections in `std::collections`. You build
the task queues yourself with `Mutex` and `Condvar`: do not use
`std::sync::mpsc` or ready-made pools for them. The tests cannot tell the
difference, but it is exactly what this project teaches.

## Expected initial failure

The starter compiles and answers any script with
`error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`
on stderr, empty stdout and exit code 1. That is why every test fails at first.
