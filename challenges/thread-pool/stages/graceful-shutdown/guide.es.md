## Apagado ordenado: drenar, cancelar y unir

Desde la primera etapa, el fin del guion hace un apagado implícito: deja terminar todo, une a los trabajadores e imprime el reporte. Ahora el guion controla el apagado de forma explícita, como lo hace un servidor que recibe una señal de terminación: puede **drenar** lo pendiente o **cancelarlo**, y en ambos casos tiene que unir a todos sus hilos sin perder ni dejar colgado nada. Es la diferencia entre [`shutdown` y `shutdownNow`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html "ExecutorService de Java: shutdown deja terminar lo encolado; shutdownNow intenta detener todo y devuelve lo que no empezó") en los pools de Java.

### Comandos nuevos

- `shutdown`: cierra el pool. Deja de aceptar envíos nuevos, pero las tareas que ya estaban en cola **sí** se ejecutan.
- `abort`: cierra el pool y **cancela** de inmediato todas las tareas en cola: nunca se ejecutan y el reporte las muestra como `task <id> cancelled -`. Las tareas que ya corrían no se interrumpen (un hilo no se puede matar de forma segura) y terminan normalmente.
- `join`: el conductor espera hasta que **todos** los trabajadores hayan salido. Exige un `shutdown` o un `abort` en alguna línea anterior; sin él, los trabajadores esperarían trabajo para siempre, así que es un error de validación.

Reglas que completan el contrato:

- Con el pool cerrado, `submit` no encola: la tarea se rechaza con `task <id> rejected closed`. Aunque la política sea `block` y la cola esté llena, no espera.
- Repetir `shutdown` o `join` no tiene efecto adicional. `abort` después de `shutdown` cancela lo que siga en cola. `shutdown` después de `abort` no cambia nada.
- Al llegar al final del guion: si el pool no está cerrado, se hace un `shutdown` implícito; si no se hizo `join`, se hace un `join` implícito; luego se imprime el reporte. Es justo lo que tu programa ya hacía.
- `wait-started`, `wait-finished` y `await` sobre una tarea cancelada regresan de inmediato (`await 2 cancelled -`).
- Los demás comandos siguen funcionando con el pool cerrado: `open`, `stats`, `await`. Después de `join`, `stats` muestra `queued=0 running=0`.
- Una tarea cancelada sale de la cola sin pasar por `running` ni `finished`: la invariante es `queued + running + finished = aceptadas - canceladas`. El contador `cancelled` del resumen la cuenta.

```mermaid
---
title: Estados finales de una tarea
---
stateDiagram-v2
  [*] --> queued: submit aceptado
  [*] --> rejected: cola llena o pool cerrado
  queued --> running: un trabajador la toma
  queued --> cancelled: abort
  running --> finished: ok, error o panic
  finished --> [*]
  rejected --> [*]
  cancelled --> [*]
```

### Ejemplo: drenar contra cancelar

```text
pool 1
submit 1 wait=a
submit 2 fib=5
submit 3 fib=6
wait-started 1
abort
open a
join
stats
```

```text
stats queued=0 running=0 finished=1
task 1 ok -
task 2 cancelled -
task 3 cancelled -
summary ok=1 error=0 panic=0 rejected=0 cancelled=2
```

La tarea 1 ya corría cuando llegó `abort`, así que termina en cuanto el conductor abre `a`. Las tareas 2 y 3 estaban en cola y se cancelan. Con `shutdown` en lugar de `abort`, las dos se ejecutarían (`task 2 ok 5`, `task 3 ok 8`) y `stats` mostraría `finished=3`. Observa que el `open a` va **después** de `abort`: si fuera antes, el trabajador podría alcanzar a tomar la tarea 2 y el resultado dependería del planificador.

### Cuándo puede salir un trabajador

Un trabajador sale de su ciclo cuando el pool está cerrado y no queda nada en la cola. Mientras el pool siga abierto, una cola vacía solo significa "espera". En esta etapa ninguna tarea puede crear otras, así que esa condición basta; en la etapa 8 verás un caso en el que un trabajador ocioso tampoco debe salir mientras otra tarea siga corriendo.

### Cómo implementarlo

- Guarda `cerrado` y `abortado` en el estado que protege el mutex del pool.
- `shutdown`: marca `cerrado` y avisa con `notify_all`, para que los trabajadores ociosos revisen si deben salir.
- `abort`: con el candado tomado, vacía la cola marcando cada tarea como cancelada, ajusta `queued` y avisa a todos, incluido el conductor si espera alguna de esas tareas.
- `join`: [espera a cada hilo](ref:join "Bloquea hasta que el hilo indicado termina") una sola vez. En C++, llamar a `join` sobre un `std::thread` ya unido lanza `std::system_error`; en Go, `sync.WaitGroup` resuelve la espera de todos.
- En `submit`, revisa `cerrado` antes que la capacidad: un pool cerrado rechaza sin bloquear.

### Errores

Además de los anteriores, con `error: line N:`: `join` sin un `shutdown` o `abort` en una línea anterior, y `shutdown`, `abort` o `join` con argumentos.

### Pruébalo en local

```sh
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 fib=5\nsubmit 3 fib=6\nwait-started 1\nshutdown\nopen a\njoin\nstats\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 fib=5\nsubmit 3 fib=6\nwait-started 1\nabort\nopen a\njoin\nstats\n' | ./.shipcode/app
```

Compara las dos salidas: misma entrada, una línea distinta, y las tareas 2 y 3 cambian de `ok` a `cancelled`.

### Si una prueba falla

- **`abort-cancels-queued-tasks` reporta las tareas 2 y 3 como `ok`**: `abort` no vacía la cola.
- **`submit-after-shutdown-is-rejected` ejecuta la tarea 2**: `submit` no revisa si el pool está cerrado.
- **`join-waits-for-running-tasks` muestra `running=1`**: `join` regresó antes de que el trabajador saliera.
- **`closed-pool-does-not-block-submit` agota el tiempo**: con `block` y la cola llena, el envío espera aunque el pool esté cerrado; el conductor nunca llega a `open a`.
- **`end-of-script-joins-after-abort` agota el tiempo**: algún trabajador ocioso no despierta al cerrarse el pool, o el fin del guion no hace el `join` implícito tras un `abort`.
- **El programa aborta con `std::system_error` (C++)**: unes dos veces el mismo hilo.

### Criterios de aceptación

- `shutdown-drains-the-queue`: `shutdown` deja terminar las tareas en cola.
- `abort-cancels-queued-tasks`: `abort` cancela lo que está en cola y deja terminar lo que corre.
- `submit-after-shutdown-is-rejected`: un pool cerrado rechaza envíos nuevos con `rejected closed`.
- `join-waits-for-running-tasks`: `join` regresa solo cuando termina la tarea que corre.
- `abort-after-shutdown`: `abort` después de `shutdown` cancela lo que quedaba en cola.
- `closed-pool-does-not-block-submit`: con el pool cerrado, `block` no espera: rechaza de inmediato.
- `await-cancelled-and-closed`: `await` reporta `cancelled` y `rejected closed`.
- `end-of-script-joins-after-abort`: sin `join` explícito, el fin del guion también espera a los trabajadores.
- `repeated-shutdown-and-join`: repetir `shutdown` y `join` no tiene efecto adicional.
- `error-join-without-shutdown`: rechaza `join` sin un `shutdown` o `abort` anterior.
- `error-abort-with-arguments`: rechaza `abort` con argumentos.
