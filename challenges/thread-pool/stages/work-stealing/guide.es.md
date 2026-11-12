## Colas locales y robo de trabajo

Ya tienes un pool completo: cola compartida, variables de condición, cola acotada, errores y apagado. Le quedan dos debilidades. Todos los trabajadores compiten por el mismo candado para sacar trabajo. Y las tareas no pueden crear otras tareas, algo que hace casi cualquier cálculo recursivo o canalización real. El [robo de trabajo](https://en.wikipedia.org/wiki/Work_stealing "Cada trabajador tiene su propia cola y los ociosos roban de las colas ajenas") resuelve ambas: cada trabajador tiene su propia cola, las subtareas van a la cola de quien las crea, y un trabajador ocioso roba de la cola de otro. Así funcionan el planificador de Go, Tokio, el `ForkJoinPool` de Java y Rayon.

### Novedades del guion

- `define ID PASO...`: declara una **subtarea** con el mismo formato que `submit`, pero sin enviarla.
- Paso `spawn=ID`: desde una tarea que está corriendo, envía la subtarea `ID` a la cola local del trabajador que la ejecuta.
- `steals`: el conductor imprime `steals <n>`, el total de robos hasta ese momento.

### Las reglas

Cada trabajador tiene un número del 0 al N-1 (en el orden en que lo creas) y una **cola local** de doble extremo.

1. `submit` (el conductor) agrega al final de la **cola global**, como hasta ahora. La capacidad de `queue` solo aplica a esta cola.
2. `spawn=ID`, ejecutado por una tarea que corre en el trabajador _i_, agrega la subtarea al **final** de la cola local de _i_. Nunca espera ni se rechaza por capacidad. Si el pool fue abortado, la subtarea se cancela al instante (`cancelled`); después de un `shutdown` sí se acepta, porque es parte del trabajo que se está drenando.
3. Un trabajador que busca trabajo revisa, en este orden:
   1. su propia cola local, por el **final**: primero la subtarea **más reciente** (LIFO);
   2. la cola global, por el **frente**: la tarea más antigua (FIFO);
   3. **robar**: entre los **otros** trabajadores con cola local no vacía, elige el que tenga **más** tareas (si empatan, el de número menor) y toma del **frente** de su cola: la tarea **más antigua** de ese trabajador.
   4. si no encontró nada: sale si el pool está cerrado y **ninguna tarea está corriendo**; si no, espera.
4. Cualquier cola local con al menos una tarea se puede robar, aunque tenga una sola. Una regla que exigiera dos o más bloquearía el primer ejemplo de abajo, porque la única tarea que puede destrabar al trabajador está sola en su cola.
5. Un **robo** es cada tarea tomada de la cola local de otro trabajador (paso 3.3). Tomar de la cola global o de la propia no es un robo.
6. En `stats`, `queued` cuenta las tareas de la cola global **y** de todas las colas locales.

```mermaid
---
title: Dónde busca trabajo el trabajador i
---
flowchart TD
  start([Trabajador libre]) --> own{¿Su cola local tiene tareas?}
  own -- sí --> lifo[Toma la más reciente: final de su cola]
  own -- no --> global{¿La cola global tiene tareas?}
  global -- sí --> fifo[Toma la más antigua de la cola global]
  global -- no --> victim{¿Otro trabajador tiene tareas en su cola?}
  victim -- sí --> steal[Roba la más antigua del que tiene más, empate al número menor]
  victim -- no --> done{¿Pool cerrado y nadie corriendo?}
  done -- sí --> exit([Sale])
  done -- no --> sleep[Espera en la variable de condición]
  sleep --> start
```

¿Por qué extremos opuestos? El dueño trabaja en profundidad (lo último que creó sigue caliente en caché) y el ladrón se lleva la tarea más vieja, que en un cálculo recursivo suele ser la más grande. Además, dueño y ladrón tocan extremos distintos de la cola, lo que reduce los choques; es la idea de la [deque de Chase y Lev](https://doi.org/10.1145/1073970.1073974 "Dynamic Circular Work-Stealing Deque (SPAA 2005): el dueño opera por un extremo y los ladrones por el otro") y del [algoritmo de Blumofe y Leiserson](https://doi.org/10.1145/324133.324234 "Scheduling Multithreaded Computations by Work Stealing (JACM 1999)").

La condición de salida de la regla 3.4 es más estricta que la de la etapa anterior: una tarea que sigue corriendo todavía puede crear subtareas, y quizá solo un trabajador ocioso pueda ejecutarlas.

### Validación

- `define` sigue las mismas reglas que `submit`: id único entre `submit` y `define`, y al menos un paso.
- `spawn=ID` exige que `ID` se haya definido con `define` en una línea **anterior**. Cada subtarea definida puede aparecer en **un solo** paso `spawn` de todo el guion. Una subtarea no puede crearse a sí misma (no está definida antes de su propia línea).
- `wait-started`, `wait-finished` y `await` también aceptan ids de subtareas definidas en líneas anteriores.
- El reporte incluye las tareas enviadas y las subtareas que llegaron a crearse (o que se cancelaron al crearse). Una subtarea definida que nunca se creó no aparece.

### Ejemplo: un robo que evita un bloqueo

```text
pool 2
define 2 open=a
submit 1 spawn=2 wait=a
wait-finished 1
steals
```

```text
steals 1
task 1 ok -
task 2 ok -
summary ok=2 error=0 panic=0 rejected=0 cancelled=0
```

La tarea 1 pone la subtarea 2 en la cola local de su trabajador y se queda esperando `a`, que solo abre la 2. Su dueño está ocupado esperando, así que la única salida es que el otro trabajador la robe: `steals 1`. Si las subtareas fueran a la cola global, el resultado también terminaría, pero con `steals 0`; si no hubiera robo, nunca terminaría.

### Ejemplo: el dueño toma primero lo más reciente

```text
pool 1
define 2 wait=a
define 3 open=a
submit 1 spawn=2 spawn=3
wait-finished 1 2 3
steals
```

Con un solo trabajador no hay robos. Al terminar la tarea 1, su cola local tiene `[2, 3]`: toma la 3 (la más reciente), que abre `a`, y luego la 2 pasa sin esperar. Si tomara la 2 primero, se bloquearía para siempre. La salida empieza con `steals 0`.

### Cómo implementarlo

- Da a cada trabajador una [cola de doble extremo](ref:deque "Secuencia con inserción y extracción eficientes por ambos extremos"). Lo más simple es proteger todas las colas con el mismo mutex del pool: es correcto y pasa las pruebas. La versión de alto rendimiento usa un candado por cola; entonces cuida que contadores e instantáneas sigan siendo consistentes.
- La tarea necesita saber en qué trabajador corre para poder hacer `spawn`: pásale un contexto con el número de trabajador y una referencia al pool.
- Al agregar una subtarea, avisa a los trabajadores ociosos: podrían robarla.
- `abort` vacía también las colas locales. Un `spawn` posterior a `abort` registra la subtarea como cancelada.
- Las subtareas no ocupan capacidad: compara la capacidad solo con la cola global.

### Mídelo en local (no se evalúa)

Las pruebas no miden contención porque depende de la máquina y del planificador; el contador de robos es la métrica que sí puedes fijar con escenarios. Aun así, conviene ver cómo varía:

```sh
{ printf 'pool 4\n'; i=2; s=''; while [ "$i" -le 2001 ]; do printf 'define %d fib=40\n' "$i"; s="$s spawn=$i"; i=$((i + 1)); done; printf 'submit 1%s\nwait-finished 1\nsteals\n' "$s"; } > abanico.txt
time ./.shipcode/app < abanico.txt | grep steals
```

Ejecútalo varias veces: el número de robos cambia de una corrida a otra. Compara también el tiempo con un candado global contra un candado por cola.

### Si una prueba falla

- **`idle-worker-steals-blocking-child` agota el tiempo**: no hay robo, los ociosos no despiertan al crearse una subtarea, o exiges dos tareas para robar.
- **Sale `steals 0` donde se espera un robo**: las subtareas van a la cola global en lugar de a la local.
- **`owner-runs-newest-child-first` agota el tiempo**: el dueño toma de su cola por el frente.
- **`own-deque-before-global-queue` agota el tiempo**: revisas la cola global antes que la propia.
- **`thief-takes-oldest-task` agota el tiempo**: el ladrón toma por el final.
- **`thief-picks-longest-deque` agota el tiempo, a veces sí y a veces no**: eliges a la víctima por número o al azar, no por longitud. Falla de forma intermitente porque qué trabajador toma cada tarea depende del planificador.
- **`subtasks-count-as-queued` muestra `queued` de menos**: no cuentas las colas locales.
- **`capacity-ignores-subtasks` rechaza la tarea 5**: estás contando subtareas contra la capacidad.
- **`abort-cancels-subtasks` ejecuta las subtareas**: `abort` no vacía las colas locales o `spawn` no revisa si el pool fue abortado.
- **`shutdown-waits-for-running-spawners` agota el tiempo**: un trabajador ocioso sale mientras otra tarea todavía corre y luego crea la subtarea que nadie ejecuta.

### Criterios de aceptación

- `idle-worker-steals-blocking-child`: la tarea que desbloquea a un trabajador está en su propia cola y otro la roba.
- `owner-runs-newest-child-first`: el dueño saca primero la subtarea más reciente (LIFO).
- `own-deque-before-global-queue`: un trabajador vacía su propia cola antes que la cola global.
- `thief-takes-oldest-task`: el ladrón se lleva la subtarea más antigua (FIFO).
- `thief-picks-longest-deque`: la víctima es el trabajador con más subtareas en su cola.
- `subtasks-count-as-queued`: las subtareas en colas locales cuentan como `queued` en `stats`.
- `capacity-ignores-subtasks`: la capacidad de `queue` limita solo los envíos del guion, no las subtareas.
- `abort-cancels-subtasks`: `abort` también vacía las colas locales y cancela subtareas posteriores.
- `shutdown-accepts-subtasks`: con `shutdown`, las subtareas creadas durante el drenado sí se ejecutan.
- `shutdown-waits-for-running-spawners`: un trabajador ocioso no sale mientras una tarea en curso aún puede crear subtareas.
- `full-pipeline`: integración de cola acotada, subtareas, errores, pánicos, `await` y apagado.
- `error-spawn-undefined-task`: rechaza `spawn` de una tarea no definida antes.
- `error-spawn-twice`: rechaza `spawn` repetido de la misma subtarea.
- `error-define-reuses-id`: rechaza `define` con un id ya usado.
