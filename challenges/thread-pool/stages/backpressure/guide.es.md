## Una cola acotada: bloquear o rechazar

Ya tienes un pool que reparte desde una cola FIFO, espera con variables de condición y publica instantáneas exactas. Pero su cola no tiene límite: si el guion envía tareas más rápido de lo que los trabajadores las terminan, la cola crece sin freno, consume memoria y cada tarea nueva espera más. La **contrapresión** (_backpressure_) pone un tope y devuelve el problema a quien produce el trabajo: o espera, o recibe un rechazo inmediato. Es lo que hacen las [políticas de rechazo](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html "ThreadPoolExecutor de Java combina una cola acotada con políticas para el envío cuando está llena") de los pools de producción.

### Comando nuevo: `queue`

```text
queue <capacidad> <block|reject>
```

- Es opcional y, si aparece, debe ser el **segundo** comando, justo después de `pool`. Sin él, la cola no tiene límite, como hasta ahora.
- La capacidad va de 1 a 1000 y cuenta las tareas **en espera** (`queued`). Las que ya están corriendo no ocupan lugar: un lugar se libera cuando un trabajador **toma** una tarea, no cuando la termina.
- `block`: si la cola está llena cuando el conductor ejecuta `submit`, el conductor espera hasta que haya lugar y entonces encola. No se pierde nada; los comandos siguientes se ejecutan después.
- `reject`: si la cola está llena, la tarea se rechaza en ese instante. Nunca se ejecuta y el reporte la muestra como `task <id> rejected full`. Cuenta en el `rejected` del resumen.

Una tarea rechazada no está en la cola ni corriendo ni terminada: `stats` no la cuenta, y la invariante pasa a ser `queued + running + finished = tareas aceptadas`. `wait-started` y `wait-finished` sobre una tarea rechazada regresan de inmediato, porque ya nunca va a empezar.

### Ejemplo con `reject`

```text
pool 1
queue 1 reject
submit 1 wait=a
wait-started 1
submit 2 fib=5
submit 3 sleep=5000
stats
open a
```

```text
stats queued=1 running=1 finished=0
task 1 ok -
task 2 ok 5
task 3 rejected full
summary ok=2 error=0 panic=0 rejected=1 cancelled=0
```

El único trabajador está bloqueado en `a`, así que la tarea 2 ocupa el único lugar y la 3 se rechaza. Si tu pool la aceptara, la ejecutaría y dormiría 5 s: la prueba agotaría su tiempo.

### Ejemplo con `block`

```text
pool 1
queue 1 block
submit 1 sleep=300
wait-started 1
submit 2 wait=a
submit 3 fib=6
stats
open a
```

```text
stats queued=1 running=1 finished=1
task 1 ok -
task 2 ok -
task 3 ok 8
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

La tarea 2 llena la cola, así que `submit 3` espera. Unos 300 ms después, el trabajador termina la tarea 1 y toma la 2 (que se queda esperando `a`): se libera el lugar y la tarea 3 entra. Cuando el conductor llega a `stats`, la tarea 1 terminó, la 2 corre y la 3 espera. Sin límite, `submit 3` no esperaría y `stats` mostraría `queued=2 running=1 finished=0`.

### Cómo implementarlo

- En `submit`, con el candado tomado: si la cola está llena y la política es `reject`, registra el resultado `rejected full` y regresa; si es `block`, espera en una [variable de condición](ref:condvar "Permite que un hilo duerma hasta que otro le avise que el estado cambió") ("hay lugar") con el predicado en un ciclo.
- Cuando un trabajador saca una tarea de la cola, avisa a quien espera lugar. Puede ser la misma variable de condición del pool con `notify_all`, o una dedicada.
- La capacidad compara contra el tamaño de la cola de espera, nunca contra las tareas que corren.
- `block` puede bloquear al conductor para siempre si todos los trabajadores esperan compuertas que solo el conductor abriría. Eso es un bloqueo del guion; las pruebas no lo hacen.

### Errores

Además de los anteriores, con `error: line N:`: capacidad fuera de 1..1000 (`queue 0 block`), una política distinta de `block` o `reject`, un número de argumentos distinto de dos, y `queue` en cualquier posición que no sea el segundo comando (también si aparece dos veces).

### Pruébalo en local

```sh
printf 'pool 1\nqueue 1 reject\nsubmit 1 wait=a\nwait-started 1\nsubmit 2 fib=5\nsubmit 3 sleep=5000\nstats\nopen a\n' | ./.shipcode/app
time (printf 'pool 1\nqueue 1 block\nsubmit 1 sleep=300\nwait-started 1\nsubmit 2 wait=a\nsubmit 3 fib=6\nstats\nopen a\n' | ./.shipcode/app)
```

El segundo debe tardar unos 300 ms: es el tiempo que `submit 3` pasa bloqueado.

### Si una prueba falla

- **`reject-when-queue-full` agota el tiempo**: aceptaste la tarea 3 y se ejecutó su `sleep=5000`.
- **`block-until-there-is-room` muestra `queued=2`**: ignoras la capacidad; con `block`, el envío debe esperar.
- **`capacity-counts-waiting-tasks-only` rechaza la tarea 3 o la 4**: estás contando también las tareas que corren.
- **`room-frees-when-task-starts` rechaza la tarea 4**: liberas el lugar cuando la tarea termina, no cuando empieza.
- **`block-policy-loses-nothing` agota el tiempo**: el trabajador saca tareas sin avisar al conductor que espera lugar.

### Criterios de aceptación

- `reject-when-queue-full`: con `reject` y la cola llena, el envío se rechaza y la tarea nunca corre.
- `block-until-there-is-room`: con `block`, el envío espera a que un trabajador saque una tarea de la cola.
- `capacity-counts-waiting-tasks-only`: la capacidad cuenta solo tareas en espera, no las que corren.
- `room-frees-when-task-starts`: el lugar se libera cuando la tarea empieza, no cuando termina.
- `reject-several-in-a-row`: cada envío por encima de la capacidad se rechaza.
- `block-policy-loses-nothing`: con `block`, muchos envíos esperan su turno y ninguno se pierde.
- `no-queue-line-means-unbounded`: sin línea `queue` la cola no tiene límite.
- `error-capacity-zero`: rechaza una capacidad de 0.
- `error-unknown-policy`: rechaza una política distinta de `block` o `reject`.
- `error-queue-not-after-pool`: rechaza `queue` si no es el comando inmediato a `pool`.
