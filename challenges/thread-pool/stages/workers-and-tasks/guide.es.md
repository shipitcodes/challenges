## Un pool de hilos que ejecuta un guion de tareas

Un **pool de hilos** (_thread pool_) es un conjunto fijo de hilos de trabajo —los **trabajadores**— que toman tareas de una cola y las ejecutan. En lugar de crear un hilo por tarea, reutilizas N hilos para miles de tareas. Así funcionan por dentro los servidores web, los runtimes asíncronos y los frameworks de tareas.

Para probarlo de forma reproducible, tu programa también es un pequeño intérprete: lee por la entrada estándar un **guion de tareas**, lo ejecuta sobre tu pool y escribe en stdout un reporte determinista. En esta primera etapa el guion crea el pool y envía tareas que calculan y duermen. Cada etapa siguiente añade comandos al mismo guion, y todo lo que construyas aquí sigue vigente hasta el final.

### Cómo se ejecuta tu programa

- Cada prueba compila tu proyecto con el `build` de `shipcode.yml` (una vez) y ejecuta `run` desde la raíz del proyecto, con el guion completo en stdin. No hay argumentos, variables de entorno ni archivos extra.
- Tu programa lee **todo** stdin, lo valida y, solo si es válido, crea los hilos y ejecuta el guion.
- La prueba compara stdout byte a byte y el código de salida: 0 si el guion es válido, 1 si no.
- El starter ya compila y responde a cualquier entrada con `error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`, stdout vacío y código 1. Por eso, al principio, todas las pruebas fallan a propósito.
- Cada vez que ejecutas `shipcode test`, también se repiten las pruebas de las etapas que ya completaste.

### Modelo mental

```mermaid
---
title: Del guion al reporte
---
flowchart LR
  guion[Guion en stdin] --> conductor[Conductor: hilo principal]
  conductor -- submit --> cola[(Cola de tareas)]
  cola --> t1[Trabajador 1]
  cola --> t2[Trabajador 2]
  cola --> tn[Trabajador N]
  t1 --> res[Resultados por id]
  t2 --> res
  tn --> res
  res --> reporte[Reporte en stdout]
```

- El **conductor** es el hilo principal de tu programa: ejecuta los comandos del guion uno por uno, en orden.
- `submit` entrega una tarea al pool y regresa de inmediato: el conductor no espera a que la tarea termine.
- Los **trabajadores** son exactamente N hilos creados con `pool N`. Cada uno ejecuta una tarea a la vez y, al terminarla, toma otra.
- Cuando el guion se acaba, el programa espera a que **todas** las tareas terminen, une (_join_) a cada hilo y solo entonces imprime el reporte.
- En Go, un trabajador es una de las N goroutines que el pool lanza al crearse; son las únicas que ejecutan tareas (lo explica el README del starter).

### El guion

Cada línea es un comando. Las palabras se separan con uno o más espacios o tabuladores, y los que quedan al principio o al final no cuentan. Se ignoran las líneas vacías y las que empiezan con `#` (comentarios). Si una línea termina en `\r`, se descarta ese `\r`. Las líneas se numeran desde 1 contando también las vacías y los comentarios.

Comandos de esta etapa:

- `pool W`: crea el pool con `W` trabajadores, de 1 a 64. Debe ser el primer comando y aparecer una sola vez.
- `submit ID PASO...`: envía la tarea `ID` (de 1 a 999999, sin repetir) con uno o más pasos.

Una tarea es una lista de **pasos** `nombre=valor` que el trabajador ejecuta en orden:

- `fib=N`, con N de 0 a 90: calcula el N-ésimo número de [Fibonacci](https://en.wikipedia.org/wiki/Fibonacci_sequence "fib(0) = 0, fib(1) = 1 y cada término es la suma de los dos anteriores") (`fib(10) = 55`, `fib(90) = 2880067194370816120`, que cabe en un entero de 64 bits). El valor de la tarea pasa a ser ese número.
- `sleep=MS`, con MS de 0 a 10000: el trabajador duerme MS milisegundos.

El **valor** de una tarea es el resultado de su último paso `fib`; si no tiene ninguno, su valor es `-`. Los números son dígitos decimales, sin signo y sin ceros a la izquierda (`0` sí es válido).

### El reporte

Cuando todas las tareas terminaron, imprime una línea por tarea en orden **numérico** ascendente de id y, al final, una línea de resumen:

```text
task <id> <estado> <detalle>
summary ok=<n> error=<n> panic=<n> rejected=<n> cancelled=<n>
```

En esta etapa toda tarea termina con estado `ok` y su detalle es su valor. El resumen lleva siempre los cinco contadores, en ese orden. Por ahora `error`, `panic`, `rejected` y `cancelled` valen 0; las etapas siguientes les dan sentido (errores, pánicos, cola llena y cancelación). Cada línea usa un espacio entre campos y termina en `\n`.

Ejemplo de guion:

```text
pool 2
submit 3 fib=10
submit 1 sleep=50 fib=1
submit 2 sleep=0
```

Salida esperada:

```text
task 1 ok 1
task 2 ok -
task 3 ok 55
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

Un guion con solo `pool 4` imprime únicamente la línea `summary` con los cinco contadores en cero.

### Errores

Valida el guion completo **antes** de crear hilos. Si encuentras un problema, no ejecutes nada ni escribas nada en stdout: escribe en stderr `error: line N: <motivo>`, donde N es la primera línea con problema, y termina con código 1. El motivo es texto libre; las pruebas comprueban el prefijo `error: line N:`. Si el guion no tiene ningún comando (está vacío o solo tiene comentarios), el mensaje es `error: empty script`.

En esta etapa son errores:

- que el primer comando no sea `pool`, o que `pool` aparezca dos veces;
- un número fuera de rango o mal escrito (`pool 0`, `pool 65`, `fib=91`, `sleep=2s`);
- `submit` sin id o sin pasos, un id repetido, un paso sin `=` o con un nombre que no existe;
- un comando que no existe.

Las etapas siguientes añaden comandos y pasos nuevos. Mientras no los implementes, para tu programa son desconocidos; ninguna prueba de esta etapa depende de ellos.

### Por qué una prueba mide tiempo

Una prueba envía 16 tareas de 300 ms a un pool de 8 trabajadores. En paralelo terminan en unos 600 ms; en serie tardarían 4.8 s. El límite de tiempo de esta etapa es 2.5 s por prueba: solo pasa si las tareas de verdad se ejecutan a la vez.

```chart
type: bar
title: 16 tareas de 300 ms
unit: ms
En serie: 4800
Límite de la prueba: 2500
8 trabajadores: 600
```

Un `sleep` no consume CPU, así que el paralelismo se nota aunque la máquina de pruebas tenga un solo núcleo.

### Cómo implementarlo

- Separa dos piezas. El **intérprete** valida las líneas y ejecuta los comandos. El **pool** tiene los hilos y la cola, y no sabe nada del guion: recibe tareas como funciones o closures. El starter ya trae un archivo para cada una.
- Primero valida todas las líneas y construye una lista de comandos; después crea el pool; después ejecuta los comandos en orden.
- Lanza los N hilos con [crear un hilo](ref:thread-spawn "Arranca una función en un hilo nuevo del sistema operativo"). Cada trabajador repite: tomar la siguiente tarea de una cola compartida, ejecutarla, guardar su resultado.
- Comparte la cola y los resultados protegiéndolos con un [mutex](ref:mutex "Candado de exclusión mutua: solo un hilo a la vez entra a la sección que protege"). Toma el candado solo para sacar la tarea o guardar el resultado; **ejecuta la tarea con el candado suelto**, o tus trabajadores correrán de uno en uno. La siguiente etapa explica por qué el candado es imprescindible.
- Para saber cuándo terminar: cuando el guion se acabó y la cola está vacía, cada trabajador sale de su ciclo. El conductor espera a cada uno con [join](ref:join "Bloquea hasta que el hilo indicado termina").
- `sleep` es [dormir el hilo actual](ref:sleep "Suspende el hilo actual al menos el tiempo indicado"). Calcula `fib` de forma iterativa con enteros sin signo de 64 bits; la versión recursiva es demasiado lenta para N = 90.
- Guarda los resultados en un [mapa](ref:result-map "Diccionario de clave a valor") de id a resultado y ordena los ids como enteros al final: `10` va después de `9`.

### Pruébalo en local

Compila con el comando `build` de tu `shipcode.yml` y luego:

```sh
printf 'pool 2\nsubmit 3 fib=10\nsubmit 1 sleep=50 fib=1\nsubmit 2 sleep=0\n' | ./.shipcode/app
echo "exit=$?"
{ printf 'pool 8\n'; i=1; while [ "$i" -le 16 ]; do printf 'submit %d sleep=300\n' "$i"; i=$((i + 1)); done; } > paralelo.txt
time ./.shipcode/app < paralelo.txt
printf 'pool 2\nsubmit 1 cook=3\n' | ./.shipcode/app
echo "exit=$?"
```

El segundo comando debe tardar cerca de 0.6 s. El último debe imprimir `error: line 2: ...` en stderr y `exit=1`.

### Si una prueba falla

- **`sleeps-overlap-across-workers` agota el tiempo**: tus tareas corren en serie. ¿Ejecutas la tarea con el candado de la cola tomado? ¿Creas de verdad N hilos? ¿Haces `join` de cada hilo justo después de crearlo en vez de al final? En Rust, `while let Some(t) = cola.lock().unwrap().pop_front() { ... }` mantiene el candado durante todo el cuerpo del ciclo: saca la tarea en una sentencia aparte.
- **Los ids salen como `10` antes de `9`**: los estás ordenando como texto.
- **Falta una tarea o aparece dos veces**: imprimiste el reporte antes de que todos los trabajadores terminaran, o dos trabajadores tomaron la misma tarea.
- **Una prueba de error falla porque hubo salida**: estás ejecutando o imprimiendo antes de terminar de validar.
- **El número de línea del error no coincide**: cuenta también las líneas vacías y los comentarios.

### Criterios de aceptación

- `fib-results-by-id`: calcula `fib` en los trabajadores y reporta por id ascendente.
- `ids-sorted-numerically`: ordena los ids como números (2, 9, 10, 100).
- `last-fib-step-is-the-value`: con varios pasos el valor es el del último `fib`; sin `fib` es `-`.
- `single-worker-runs-everything`: un pool de un trabajador ejecuta todas las tareas.
- `sleeps-overlap-across-workers`: 16 tareas de 300 ms en 8 trabajadores terminan dentro del límite de 2.5 s.
- `pool-without-tasks`: un guion con solo `pool` imprime únicamente el resumen.
- `comments-blank-lines-and-spacing`: ignora comentarios y líneas vacías y acepta espacios repetidos y tabuladores.
- `thirty-tasks-on-three-workers`: 30 tareas en 3 trabajadores, cada resultado exactamente una vez.
- `error-first-command-not-pool`: error en la línea 1 si el primer comando no es `pool`.
- `error-workers-out-of-range`: rechaza `pool 0` y reporta su línea (la 2, porque la 1 es un comentario).
- `error-unknown-step`: rechaza un paso desconocido.
- `error-duplicate-task-id`: rechaza un id repetido.
- `error-fib-out-of-range`: rechaza `fib=91`.
- `error-unknown-command-prints-nothing`: una línea inválida después de líneas válidas: no se ejecuta ni se imprime nada.
- `error-empty-script`: un guion sin comandos produce `error: empty script`.
