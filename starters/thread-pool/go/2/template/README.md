# {{project_name}}

Starter de Shipcode para construir **thread-pool** con {{track_slug}}. English below.

## Qué construyes

Un pool de trabajadores reutilizable y un pequeño intérprete que lo pone a
prueba. Tu programa lee por la entrada estándar un **guion de tareas** (una
instrucción por línea), ejecuta cada tarea en trabajadores reales y escribe en
stdout un reporte determinista ordenado por id de tarea:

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

## Qué es un trabajador en Go

Las goroutines no son hilos del sistema operativo: el runtime de Go las reparte
entre hilos. En este proyecto, un **trabajador** es una de las N goroutines que
tu pool lanza al crearse. Son las únicas que ejecutan tareas, cada una ejecuta
una tarea a la vez y viven hasta el apagado. No lances una goroutine por tarea:
el contrato (cuántas tareas corren a la vez, cuántas esperan en cola, quién
roba a quién) se define en términos de esos N trabajadores.

## Archivos

- `main.go`: el conductor. Lee el guion, lo valida completo y ejecuta sus
  comandos en orden. Ya imprime `error: ...` y termina con código 1 cuando
  `run` devuelve un error.
- `pool.go`: tu pool (trabajadores, colas, sincronización). Mantenlo
  independiente del formato del guion.
- `shipcode.yml`: comandos `build` y `run` que usa Shipcode.

## Requisitos

- Go 1.22 o posterior (las pruebas usan Go 1.27).
- Linux o macOS.

## Compilar y probar un guion

```sh
go build -o .shipcode/app .
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

Para reproducir una prueba, guarda su entrada en un archivo y pásala por stdin:
`./.shipcode/app < escenario.txt`. No hay arnés: las pruebas envían el guion
directamente a tu programa y comparan stdout byte a byte y el código de salida.

Para cazar carreras de datos en local, compila una variante con
`go build -race -o .shipcode/app-race .` y ejecuta tus guiones con ella.

## Probar y enviar

```sh
shipcode test
shipcode submit
```

`shipcode test` vuelve a ejecutar también las pruebas de las etapas que ya
completaste. Si una prueba termina por **tiempo agotado**, casi siempre es un
bloqueo mutuo (deadlock): hay goroutines esperando algo que nunca ocurrirá.

## Bibliotecas permitidas

Solo la biblioteca estándar: `sync.Mutex`, `sync.Cond`, `sync.WaitGroup`,
`time`, `strconv`, `strings`, `sort`. Las colas de tareas las construyes tú con
`sync.Mutex` y `sync.Cond`: no uses canales (`chan`) ni paquetes de pools para
ellas. Un canal con búfer ya es una cola bloqueante con su propio candado
interno; aquí construyes esa pieza tú. Las pruebas no pueden distinguirlo, pero
es exactamente lo que este proyecto enseña.

## Fallo inicial esperado

El starter compila y responde a cualquier guion con
`error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`
en stderr, stdout vacío y código 1. Por eso todas las pruebas fallan al inicio.

---

# {{project_name}} (English)

Shipcode starter to build **thread-pool** with {{track_slug}}.

## What you build

A reusable worker pool and a small interpreter that puts it to work. Your
program reads a **job script** from standard input (one instruction per line),
runs every task on real workers and writes a deterministic report to stdout,
sorted by task id:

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

## What a worker is in Go

Goroutines are not operating-system threads: the Go runtime multiplexes them
onto threads. In this project a **worker** is one of the N goroutines your pool
starts when it is created. They are the only goroutines that run tasks, each
runs one task at a time, and they live until shutdown. Do not start a goroutine
per task: the contract (how many tasks run at once, how many wait in the queue,
who steals from whom) is defined in terms of those N workers.

## Files

- `main.go`: the driver. It reads the script, validates all of it and runs its
  commands in order. It already prints `error: ...` and exits with code 1 when
  `run` returns an error.
- `pool.go`: your pool (workers, queues, synchronization). Keep it independent
  of the script format.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

## Requirements

- Go 1.22 or later (the tests use Go 1.27).
- Linux or macOS.

## Build and try a script

```sh
go build -o .shipcode/app .
printf 'pool 2\nsubmit 1 fib=10\nsubmit 2 sleep=100 fib=20\n' | ./.shipcode/app
echo "exit=$?"
```

To reproduce a test, save its input to a file and pipe it in:
`./.shipcode/app < scenario.txt`. There is no harness: the tests send the
script straight to your program and compare stdout byte for byte, plus the
exit code.

To hunt data races locally, build a separate binary with
`go build -race -o .shipcode/app-race .` and run your scripts with it.

## Test and submit

```sh
shipcode test
shipcode submit
```

`shipcode test` also re-runs the tests of the stages you already completed. If
a test ends with a **timeout**, it is almost always a deadlock: some goroutines
are waiting for something that will never happen.

## Allowed libraries

Only the standard library: `sync.Mutex`, `sync.Cond`, `sync.WaitGroup`, `time`,
`strconv`, `strings`, `sort`. You build the task queues yourself with
`sync.Mutex` and `sync.Cond`: do not use channels (`chan`) or pool packages for
them. A buffered channel already is a blocking queue with its own internal
lock; here you build that piece yourself. The tests cannot tell the
difference, but it is exactly what this project teaches.

## Expected initial failure

The starter compiles and answers any script with
`error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`
on stderr, empty stdout and exit code 1. That is why every test fails at first.
