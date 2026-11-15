## Estado protegido e instantáneas consistentes

Ya tienes una cola compartida FIFO, compuertas y N trabajadores. Ahora el conductor puede **observar** el pool: esperar a que ciertas tareas empiecen y tomar una instantánea de sus contadores. Para que la instantánea sea exacta, la cola y los contadores tienen que cambiar juntos, bajo el mismo mutex.

### Los estados de una tarea

```mermaid
---
title: Ciclo de vida de una tarea
---
stateDiagram-v2
  [*] --> queued: submit
  queued --> running: un trabajador la toma
  running --> finished: termina y guarda su resultado
  finished --> [*]
```

- `queued`: aceptada, esperando en la cola.
- `running`: un trabajador la tomó y todavía no termina. Incluye tareas que duermen o esperan una compuerta.
- `finished`: terminó y su resultado ya está guardado.

### Comandos nuevos

- `wait-started ID...`: el conductor espera hasta que **cada** tarea listada haya empezado, es decir, esté `running` o `finished`. Si ya empezó, o incluso ya terminó, regresa de inmediato. No imprime nada.
- `stats`: imprime en ese momento una línea con los tres contadores:

```text
stats queued=<Q> running=<R> finished=<F>
```

Las líneas `stats` se escriben cuando se ejecuta el comando, en el orden del guion y antes del reporte final. Los ids de `wait-started` deben corresponder a tareas enviadas con `submit` en una línea **anterior**; si no, es un error de validación aunque la tarea se envíe más abajo.

### Un ejemplo completo

```text
pool 2
submit 1 wait=a
submit 2 wait=b
submit 3 fib=5
submit 4 fib=6
wait-started 1 2
stats
open a
open b
```

```text
stats queued=2 running=2 finished=0
task 1 ok -
task 2 ok -
task 3 ok 5
task 4 ok 8
summary ok=4 error=0 panic=0 rejected=0 cancelled=0
```

Cuando `wait-started 1 2` regresa, los dos trabajadores están bloqueados en las compuertas `a` y `b`, y nadie más que el conductor puede abrirlas. Las tareas 3 y 4 no pueden empezar: el estado está quieto y la instantánea es la misma en cualquier ejecución. Las pruebas solo piden `stats` en momentos así, cuando nada puede avanzar sin que el conductor actúe. Una instantánea tomada justo después de `open a` dependería del planificador; no la uses para comparar resultados.

### La invariante y la sección crítica

En esta etapa siempre se cumple `queued + running + finished = tareas enviadas`. Para que `stats` nunca vea un estado imposible, cada transición ocurre completa dentro de una sola sección crítica:

- **Al tomar una tarea**: sacarla de la cola, restar 1 a `queued`, sumar 1 a `running` y marcarla como iniciada, todo con el candado tomado una sola vez.
- **Al terminarla**: guardar su resultado, restar 1 a `running` y sumar 1 a `finished`, también en una sola sección crítica.

Si haces cualquiera de esas transiciones en dos pasos con el candado soltado en medio, una instantánea puede ver la tarea en ningún estado o en dos.

Qué va **dentro** del candado: la cola, los contadores, el estado de cada tarea y la lectura de los contadores para `stats`. Qué **nunca** va dentro: ejecutar la tarea, dormir, esperar una compuerta. Si un trabajador conservara el candado del pool mientras su tarea espera una compuerta, `stats` y `submit` se quedarían esperando para siempre (lo comprueba `queue-usable-while-a-task-blocks`).

Trampas frecuentes al soltar el [candado](ref:lock-guard "Objeto o instrucción que libera el mutex al salir de su alcance"):

- Rust: el guardián de un `Mutex` vive hasta el final de la expresión o del bloque que lo contiene. En `while let` y `match` sobre `x.lock().unwrap()`, el candado sigue tomado dentro del cuerpo. Saca lo que necesitas a una variable y suelta el guardián (`drop`) antes de ejecutar.
- C++: delimita la sección crítica con llaves `{ ... }` alrededor del `std::lock_guard` o `std::unique_lock`.
- Go: `defer mu.Unlock()` dentro del cuerpo de un `for` no libera en cada vuelta, sino al salir de la función. Usa `Unlock()` explícito o extrae la sección crítica a una función pequeña.

### Esperar sin variables de condición (por ahora)

`wait-started` necesita que el conductor espere un cambio que hace otro hilo. En esta etapa puede hacerlo como las compuertas: tomar el candado, revisar el estado de las tareas, soltarlo, dormir 1 ms y repetir. Funciona, pero gasta CPU y añade latencia; la siguiente etapa lo cambia por variables de condición.

### Errores

Además de los anteriores, con `error: line N:`:

- `wait-started` sin ids;
- `wait-started` con un id que no se envió en una línea anterior;
- `stats` con argumentos.

### Pruébalo en local

```sh
printf 'pool 2\nsubmit 1 wait=a\nsubmit 2 wait=b\nsubmit 3 fib=5\nsubmit 4 fib=6\nwait-started 1 2\nstats\nopen a\nopen b\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 wait=b\nsubmit 3 fib=10\nwait-started 1\nstats\nopen a\nwait-started 2\nstats\nopen b\n' | ./.shipcode/app
```

El segundo debe imprimir `stats queued=2 running=1 finished=0` y luego `stats queued=1 running=1 finished=1`.

### Si una prueba falla

- **`running` supera al número de trabajadores**: estás lanzando un hilo por tarea en vez de usar N trabajadores fijos.
- **`queued` y `running` no cuadran**: cuentas una tarea como iniciada en otro momento (por ejemplo, al enviarla o después de su primer paso), o actualizas los contadores en secciones críticas distintas.
- **`finished` es menor de lo esperado**: un trabajador toma la siguiente tarea antes de registrar el final de la anterior.
- **Tiempo agotado**: algún hilo conserva el candado mientras una tarea espera, o `wait-started` nunca ve el cambio porque no lee el estado compartido.

### Criterios de aceptación

- `stats-before-any-task`: `stats` en un pool sin tareas reporta todo en cero.
- `stats-with-blocked-workers`: dos trabajadores bloqueados y dos tareas en cola.
- `stats-follow-one-worker`: instantáneas sucesivas mientras un solo trabajador avanza.
- `finished-counts-completed-tasks`: `finished` cuenta las tareas que ya terminaron.
- `wait-started-on-finished-task`: esperar el inicio de una tarea ya terminada regresa de inmediato.
- `queue-usable-while-a-task-blocks`: una tarea bloqueada no retiene el candado; se puede encolar e inspeccionar.
- `stats-with-eight-workers`: ocho trabajadores ocupados y cuatro tareas esperando.
- `error-wait-started-unknown-task`: rechaza `wait-started` de una tarea no enviada en una línea anterior.
- `error-wait-started-without-ids`: rechaza `wait-started` sin ids.
- `error-stats-with-arguments`: rechaza `stats` con argumentos.
