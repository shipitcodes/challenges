## Una sola cola compartida, sin carreras

Ya tienes N trabajadores que ejecutan tareas de un guion y un reporte ordenado por id. Ahora fijas **cómo se reparte el trabajo**: hay una sola cola compartida, en orden de llegada, y cada trabajador que queda libre toma de inmediato la tarea más antigua. Para comprobarlo de forma determinista añades **compuertas**: tareas que esperan a que otra parte del guion abra un paso.

### La carrera de la cola

Sacar una tarea parece una sola operación, pero son varias: mirar si la cola tiene algo, leer el primer elemento y quitarlo. Si dos trabajadores lo hacen a la vez sin protección, sus pasos se intercalan:

```mermaid
---
title: Dos trabajadores sin candado
---
sequenceDiagram
  participant A as Trabajador A
  participant Q as Cola [t1, t2]
  participant B as Trabajador B
  A->>Q: ¿hay tareas? sí
  B->>Q: ¿hay tareas? sí
  A->>Q: lee el primero: t1
  B->>Q: lee el primero: t1
  A->>Q: quita el primero
  B->>Q: quita el primero (se pierde t2)
```

El resultado: `t1` se ejecuta dos veces y `t2` nunca. Eso es una [carrera de datos](ref:data-race "Dos hilos acceden a la misma memoria a la vez, al menos uno escribe y nada ordena esos accesos"). En C++ es comportamiento indefinido (puede corromper la cola o tumbar el programa), en Go también corrompe la memoria, y en Rust el compilador ni siquiera te deja compartir la cola sin un `Mutex`. La solución es que mirar, leer y quitar ocurran **dentro de la misma sección crítica**, con el [mutex](ref:mutex "Candado de exclusión mutua: solo un hilo a la vez entra a la sección que protege") tomado.

Con un solo núcleo una carrera puede tardar miles de ejecuciones en manifestarse. Por eso no se demuestra con pruebas, se evita por construcción. Para cazarlas en local usa el [detector de carreras](ref:race-detector "Herramienta que instrumenta el programa y reporta accesos concurrentes sin sincronizar") de tu lenguaje.

### Reparto dinámico en orden de llegada

Las reglas de esta etapa:

- Hay **una** cola de espera para todo el pool. `submit` agrega la tarea al final.
- Un trabajador libre toma siempre la tarea **más antigua** (FIFO). Ninguna tarea se asigna de antemano a un trabajador concreto: ni por turnos, ni partiendo la lista en bloques.
- Mientras una tarea está bloqueada, su trabajador sigue ocupado con ella; no toma otra.

### Compuertas

Una **compuerta** es una señal con nombre que empieza cerrada y, una vez abierta, queda abierta para siempre. Los nombres tienen de 1 a 32 caracteres entre `a-z`, `0-9` y `-`.

- Paso `wait=G`: la tarea se detiene hasta que la compuerta `G` esté abierta. Si ya lo está, sigue de inmediato.
- Paso `open=G`: abre `G`. Abrir una compuerta abierta no tiene efecto.
- Comando `open G`: el conductor abre `G` en ese punto del guion y continúa sin esperar nada.

Los pasos `wait` y `open` no cambian el valor de la tarea: una tarea `wait=a fib=7` reporta `ok 13`.

### Por qué las pruebas usan compuertas

Una compuerta convierte un error de reparto en un bloqueo seguro. Mira este guion:

```text
pool 2
submit 1 wait=a
submit 2 fib=3
submit 3 open=a
```

Con una cola compartida, un trabajador toma la tarea 1 y se queda esperando; el otro toma la 2, luego la 3, abre `a` y la tarea 1 termina:

```text
task 1 ok -
task 2 ok 2
task 3 ok -
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

Si en cambio repartieras por turnos (tareas 1 y 3 al primer trabajador, la 2 al segundo), la tarea 3 quedaría detrás de la 1, que espera justamente a la 3: el programa no termina nunca y la prueba agota su tiempo. Otras pruebas usan la misma idea para comprobar que la cola es FIFO y que los N trabajadores pueden estar ocupados a la vez. Ninguna depende de cuánto tarde cada hilo: el resultado es el mismo en cualquier orden de ejecución válido.

### Casos límite y errores

- Una compuerta abierta antes de que alguien la espere sigue abierta (`gate-stays-open`).
- Varias tareas pueden esperar la misma compuerta; un solo `open` las libera a todas.
- Son errores (con `error: line N:`): `wait=` u `open=` sin nombre, un nombre con caracteres fuera de `a-z0-9-` (por ejemplo, mayúsculas) y el comando `open` sin exactamente un nombre.
- Si un guion espera una compuerta que nadie abre, tu programa se queda esperando: es un bloqueo del guion, no un error de validación. Las pruebas no lo hacen.

### Cómo implementarlo

- Guarda las tareas pendientes en una [cola de doble extremo](ref:deque "Secuencia con inserción y extracción eficientes por ambos extremos") dentro del estado que protege tu mutex. Un trabajador libre toma el candado, saca el **primer** elemento, suelta el candado y ejecuta la tarea.
- Las compuertas son un conjunto de nombres abiertos, también protegido por un mutex (el del pool u otro propio).
- Por ahora puedes esperar una compuerta con una espera activa suave: tomar el candado, revisar si está abierta, soltarlo, dormir 1 ms y repetir. En la etapa 4 la reemplazas por una variable de condición.
- **Nunca** esperes una compuerta ni duermas con el candado de la cola tomado: los demás trabajadores no podrían sacar la tarea que la abre.

### Pruébalo en local

```sh
printf 'pool 2\nsubmit 1 wait=a\nsubmit 2 fib=3\nsubmit 3 open=a\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=go\nsubmit 2 open=b\nsubmit 3 wait=b fib=21\nopen go\n' | ./.shipcode/app
```

Ambos deben terminar enseguida. Si alguno se queda colgado, interrúmpelo con Ctrl+C: es un bloqueo mutuo.

Experimento recomendado: quita el candado de la cola y ejecuta 200 tareas en 8 trabajadores con el detector de carreras (`go build -race`, `-fsanitize=thread` en C++). En Rust, observa el error de compilación que te impide hacerlo.

### Si una prueba falla

- **Agota el tiempo (`free-worker-takes-next-task`, `no-fixed-split-of-tasks`, `relay-across-workers`)**: asignas tareas a trabajadores de antemano, o un trabajador bloqueado retiene el candado de la cola.
- **`oldest-task-starts-first` agota el tiempo**: tu cola saca el elemento más reciente (LIFO) en vez del más antiguo.
- **`all-workers-run-at-once` agota el tiempo**: hay menos de N trabajadores disponibles a la vez.
- **`exactly-once-under-contention` reporta tareas repetidas o ausentes**: la extracción no es atómica.

### Criterios de aceptación

- `free-worker-takes-next-task`: el trabajador libre toma la siguiente tarea; un reparto por turnos se bloquea.
- `no-fixed-split-of-tasks`: sin bloques fijos por trabajador; partir la lista en mitades se bloquea.
- `oldest-task-starts-first`: la tarea más antigua de la cola empieza primero.
- `all-workers-run-at-once`: los 4 trabajadores corren a la vez: tres esperan y el cuarto abre.
- `driver-opens-gate`: el comando `open` libera a las tareas que esperan.
- `gate-stays-open`: una compuerta abierta queda abierta para quien llegue después.
- `relay-across-workers`: una cadena de compuertas que solo se completa con reparto dinámico.
- `exactly-once-under-contention`: 200 tareas en 8 trabajadores, sin pérdidas ni duplicados.
- `error-empty-gate-name`: rechaza `wait=` sin nombre.
- `error-invalid-gate-name`: rechaza nombres de compuerta con mayúsculas.
- `error-open-without-gate`: rechaza `open` sin compuerta.
