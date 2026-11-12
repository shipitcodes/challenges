## Resultados que se esperan y errores que llegan a su destino

Hasta ahora toda tarea termina bien. Las tareas reales fallan de dos maneras: devuelven un error de forma ordenada, o revientan (un pánico o una excepción). Un pool usable tiene que **atrapar las dos**, **entregar cada resultado a quien pregunta por esa tarea** y **seguir con todos sus trabajadores vivos**. Para pedir un resultado concreto añades `await`: la versión de este guion de un [future](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Future.html "Un marcador del resultado de una tarea asíncrona; get() espera a que esté listo") que se consulta con `get()`.

### Pasos nuevos

- `fail=MSG`: la tarea termina con un **error**, devuelto como valor por la función de la tarea. El reporte la muestra como `task <id> error MSG`.
- `panic=MSG`: el código de la tarea **revienta**: en Rust con `panic!`, en C++ lanzando una excepción, en Go con `panic`. El pool lo atrapa y el reporte muestra `task <id> panic MSG`.
- En ambos casos los pasos restantes de esa tarea **no** se ejecutan y su valor se descarta. `MSG` sigue las mismas reglas que los nombres de compuerta: de 1 a 32 caracteres entre `a-z`, `0-9` y `-`.

Una tarea que terminó con error o pánico cuenta como `finished` en `stats`, y en los contadores `error` y `panic` del resumen.

### Comando nuevo: `await`

```text
await <id>
```

El conductor espera a que la tarea llegue a un estado final e imprime en ese momento:

```text
await <id> <estado> <detalle>
```

con el mismo estado y detalle que tendrá su línea `task` en el reporte. Si la tarea ya terminó, imprime de inmediato; si fue rechazada, imprime `await <id> rejected full` sin esperar. Lleva exactamente un id, enviado en una línea anterior. Las líneas `await` salen en el orden del guion, no en el orden en que terminan las tareas.

El código de salida sigue siendo 0: que una tarea falle es un dato del reporte, no un error del programa.

### Ejemplo completo

```text
pool 2
submit 1 fib=10
submit 2 fail=disk-full
submit 3 fib=11
await 2
await 1
await 3
```

```text
await 2 error disk-full
await 1 ok 55
await 3 ok 89
task 1 ok 55
task 2 error disk-full
task 3 ok 89
summary ok=2 error=1 panic=0 rejected=0 cancelled=0
```

Y un pánico con un solo trabajador, que debe sobrevivir para ejecutar la tarea 2:

```text
pool 1
submit 1 panic=boom
submit 2 fib=12
await 1
await 2
```

```text
await 1 panic boom
await 2 ok 144
task 1 panic boom
task 2 ok 144
summary ok=1 error=0 panic=1 rejected=0 cancelled=0
```

### Cómo implementarlo

- Haz que una tarea sea una función que devuelve un resultado o un error: en Rust, un closure que devuelve `Result`; en Go, una `func` que devuelve `(valor, error)`; en C++, una función que devuelve una estructura de resultado. El paso `fail` devuelve el error; el paso `panic` revienta de verdad.
- El trabajador ejecuta cada tarea dentro de un [bloque que atrapa pánicos](ref:catch-panic "Captura un pánico o una excepción para que no termine el hilo ni el proceso") y convierte lo atrapado en el resultado `panic`:
  - Rust: `std::panic::catch_unwind` con el closure envuelto en `AssertUnwindSafe`. El mensaje llega como `String` o `&str`; usa `downcast_ref` para leerlo. El gancho por defecto imprime el pánico en stderr, lo cual está permitido; puedes silenciarlo con [`std::panic::set_hook`](https://doc.rust-lang.org/std/panic/fn.set_hook.html "Reemplaza la función que se ejecuta al ocurrir un pánico").
  - C++: un `try` / `catch (const std::exception& e)` alrededor de la tarea; el mensaje es `e.what()`. Una excepción que escapa de la función de un `std::thread` llama a `std::terminate` y mata el proceso.
  - Go: `recover()` solo funciona dentro de una función diferida de la **misma** goroutine que entró en pánico. Envuelve cada ejecución en una función pequeña con su `defer`; un pánico sin recuperar termina el programa completo.
- Guarda el resultado por id y avisa con tu variable de condición: `await` es `wait-finished` más leer ese resultado. Así cada consumidor recibe el resultado de su tarea y no el de otra.
- Nunca ejecutes una tarea con el candado del pool tomado. En Rust, un pánico con un `MutexGuard` vivo envenena el mutex (`PoisonError`) y los siguientes `lock()` fallan.

### Errores de validación

Además de los anteriores, con `error: line N:`: `fail=` o `panic=` sin mensaje o con caracteres no permitidos, `await` sin id o con más de uno, y `await` de un id no enviado en una línea anterior.

### Pruébalo en local

```sh
printf 'pool 1\nsubmit 1 panic=boom\nsubmit 2 fib=12\nawait 1\nawait 2\n' | ./.shipcode/app
echo "exit=$?"
printf 'pool 1\nsubmit 1 fib=5 fail=late sleep=5000\nsubmit 2 fib=6\nawait 1\nawait 2\n' | ./.shipcode/app
```

El primero debe terminar con `exit=0`. El segundo debe terminar enseguida: el `sleep=5000` nunca se ejecuta.

### Si una prueba falla

- **`panic-is-caught-worker-survives` agota el tiempo o el proceso termina con otro código**: el pánico mató al trabajador (o al programa) y nadie ejecutó la tarea 2.
- **`panics-keep-every-worker` agota el tiempo**: después de dos pánicos el pool tiene menos trabajadores; las tareas 3 y 4 necesitan dos a la vez.
- **`failure-skips-remaining-steps` agota el tiempo**: sigues ejecutando pasos después de `fail` o `panic`.
- **Las líneas `await` salen en otro orden**: las imprimes cuando terminan las tareas, no cuando el conductor ejecuta cada `await`.
- **El código de salida no es 0**: estás tratando el error de una tarea como un error del programa.
- **`PoisonError` en Rust**: una tarea entró en pánico mientras su hilo tenía un candado tomado.

### Criterios de aceptación

- `await-delivers-the-value`: `await` imprime el resultado de esa tarea en cuanto termina.
- `error-reaches-its-awaiter`: el error de una tarea llega a su propio `await`, no a los demás.
- `panic-is-caught-worker-survives`: un pánico se captura y el único trabajador sigue con la siguiente tarea.
- `panics-keep-every-worker`: tras dos pánicos los dos trabajadores siguen corriendo a la vez.
- `failure-skips-remaining-steps`: los pasos posteriores a `fail` o `panic` no se ejecutan.
- `await-a-rejected-task`: `await` de un envío rechazado regresa de inmediato con `rejected`.
- `awaits-print-in-script-order`: las líneas `await` siguen el orden del guion, no el de terminación.
- `summary-counts-each-outcome`: el reporte y el resumen distinguen `ok`, `error` y `panic`.
- `await-twice`: esperar dos veces la misma tarea devuelve el mismo resultado.
- `error-empty-fail-message`: rechaza `fail=` sin mensaje.
- `error-await-two-ids`: rechaza `await` con más de un id.
- `error-await-unknown-task`: rechaza `await` de un id no enviado antes.
