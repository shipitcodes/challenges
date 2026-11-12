## Esperar sin gastar CPU: variables de condición

Ya tienes una cola compartida, compuertas, `wait-started` y `stats`, y probablemente varias esperas que sondean: tomar el candado, revisar, soltarlo, dormir y repetir. En esta etapa reemplazas **todas** esas esperas por variables de condición y añades `wait-finished`, para que el conductor pueda esperar a que una tarea termine.

### El problema de sondear

Una espera que sondea tiene dos costos. Si duerme entre revisiones, tarda hasta un intervalo completo en notar cada cambio: con 10 ms por revisión, una cadena de 200 relevos puede tardar segundos. Si no duerme, consume un núcleo entero sin hacer nada útil, y en una máquina con un solo núcleo le roba tiempo justo al hilo que debería producir el cambio.

### Modelo mental

Una [variable de condición](ref:condvar "Permite que un hilo duerma hasta que otro le avise que el estado cambió") es una sala de espera asociada a un mutex:

- `wait(candado)`: suelta el mutex y duerme, **en una sola operación atómica**. Cuando la despiertan, vuelve a tomar el mutex antes de regresar.
- `notify_one` / `notify_all` (en Go, `Signal` / `Broadcast`): despiertan a un hilo que espera, o a todos.

Tres reglas que no se negocian:

1. **Espera siempre en un ciclo** que revisa el predicado. Un hilo puede despertar sin que nadie lo haya avisado (un [despertar espurio](https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html "POSIX permite que la espera regrese sin una señal; por eso el predicado se revisa en un ciclo")), o despertar cuando otro hilo ya consumió lo que esperaba.
2. **Cambia el estado con el mismo mutex tomado** y avisa después. Si cambias el estado sin el candado, el que espera puede revisar el predicado justo antes del cambio, dormirse justo después y perderse el aviso para siempre.
3. Si en la misma variable de condición esperan hilos por motivos distintos, usa `notify_all`: `notify_one` puede despertar al hilo equivocado y dejar dormido al que debía continuar.

La forma de ambos lados, en pseudocódigo:

```text
// quien espera
tomar(m)
mientras no predicado():
    esperar(cv, m)
// aquí el predicado es verdadero y el candado está tomado
soltar(m)

// quien avisa
tomar(m)
cambiar el estado
avisar_a_todos(cv)
soltar(m)
```

### Quién espera y quién avisa en tu pool

- **Un trabajador sin tarea** espera a que haya algo en la cola o a que el guion termine. Lo despiertan `submit` y el fin del guion.
- **Una tarea en `wait=G`** espera a que `G` esté abierta. La despiertan el paso `open=G` y el comando `open G`, y deben despertar a **todas** las que esperan esa compuerta.
- **El conductor** en `wait-started` o `wait-finished` espera a que una tarea cambie de estado. Lo despierta el trabajador al tomarla y al terminarla.

Puedes usar una sola variable de condición para todo el pool con `notify_all`: es lo más simple y es correcto. Separarlas (por ejemplo, una para trabajadores ociosos y otra para el conductor) evita despertares inútiles; las dos opciones pasan las pruebas.

### Comando nuevo: `wait-finished`

- `wait-finished ID...`: el conductor espera hasta que **cada** tarea listada haya terminado. Si ya terminó, regresa de inmediato. No imprime nada.
- Los ids siguen la misma regla que en `wait-started`: tareas enviadas en una línea anterior.

Junto con `stats`, permite instantáneas estables después de abrir una compuerta:

```text
pool 4
submit 1 wait=a
submit 2 wait=b
submit 3 wait=c
wait-started 1 2 3
open c
wait-finished 3
stats
open a
wait-finished 1
stats
open b
wait-finished 2
stats
```

```text
stats queued=0 running=2 finished=1
stats queued=0 running=1 finished=2
stats queued=0 running=0 finished=3
task 1 ok -
task 2 ok -
task 3 ok -
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

Si todas las compuertas comparten una variable de condición y la tarea revisa su compuerta con un `if` en lugar de un ciclo, abrir `c` también despierta a las tareas 1 y 2, que continúan sin que su compuerta esté abierta: la primera instantánea podría mostrar más de una tarea terminada.

### Una prueba con tiempo: los relevos

`ping-pong-wakeups-are-prompt` pone a dos tareas a pasarse el turno 200 veces con compuertas (`wait=a1 open=b1 wait=a2 open=b2 ...` contra `open=a1 wait=b1 open=a2 wait=b2 ...`). Con variables de condición cada relevo toma microsegundos. Un ciclo que duerme 10 ms entre revisiones puede tardar hasta 10 ms en notar cada relevo y rebasar el límite de 2 s de esta etapa. Todas las pruebas de esta etapa tienen ese límite.

### Errores

Además de los anteriores, con `error: line N:`: `wait-finished` sin ids, o con un id que no se envió en una línea anterior.

### Pruébalo en local

```sh
printf 'pool 4\nsubmit 1 wait=a\nsubmit 2 wait=a\nsubmit 3 wait=a\nwait-started 1 2 3\nopen a\nwait-finished 1 2 3\nstats\n' | ./.shipcode/app
```

Mide también cuánta CPU gasta un pool ocioso (no se evalúa, pero es revelador):

```sh
printf 'pool 8\nsubmit 1 sleep=2000\n' > ocioso.txt
time ./.shipcode/app < ocioso.txt
```

`real` debe rondar 2 s. Si `user` + `sys` también se acercan a segundos, tus trabajadores ociosos están dando vueltas en lugar de dormir. Con variables de condición, el tiempo de CPU queda cerca de cero.

### Si una prueba falla

- **`open-wakes-every-waiter`, `task-open-wakes-every-waiter` o `fifteen-waiters-one-gate` agotan el tiempo**: al abrir una compuerta usas `notify_one`; solo despierta una de las tareas que esperan.
- **`open-releases-only-its-waiters` muestra demasiadas tareas terminadas**: una tarea sigue después de despertar sin revisar que su compuerta esté abierta (un `if` en lugar de un ciclo).
- **`idle-workers-wake-for-new-work` agota el tiempo**: un aviso perdido. `submit` agrega la tarea sin avisar, avisa antes de agregarla o fuera del candado, o el trabajador revisa la cola sin el candado tomado.
- **`ping-pong-wakeups-are-prompt` agota el tiempo**: alguna espera sigue sondeando con pausas largas.
- **Las instantáneas no coinciden**: el registro del final de una tarea (resultado, `running`, `finished`) no ocurre en una sola sección crítica antes del aviso.

### Criterios de aceptación

- `open-wakes-every-waiter`: un solo `open` despierta a las tres tareas que esperan la compuerta.
- `task-open-wakes-every-waiter`: una tarea que abre la compuerta despierta a todas las que esperan.
- `open-releases-only-its-waiters`: abrir una compuerta no libera a quien espera otra; se revalida el predicado.
- `idle-workers-wake-for-new-work`: trabajadores dormidos con la cola vacía despiertan con cada nuevo envío.
- `snapshots-between-gate-openings`: `wait-finished` y `wait-started` dan instantáneas estables entre aperturas.
- `fifteen-waiters-one-gate`: quince tareas esperan la misma compuerta y todas despiertan.
- `ping-pong-wakeups-are-prompt`: 200 relevos de compuerta entre dos trabajadores, dentro del límite de 2 s.
- `error-wait-finished-without-ids`: rechaza `wait-finished` sin ids.
- `error-wait-finished-before-submit`: rechaza `wait-finished` de una tarea que se envía después.
