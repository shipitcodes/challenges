## Robo de Trabajo (Work-Stealing Architecture)

En arquitecturas avanzadas de pools de hilos (como en Go, Tokio o Java ForkJoinPool), cada hilo tiene su propia cola local de tareas. Si un hilo agota sus tareas y queda ocioso (_idle_), le **roba** tareas de la cola a otro hilo sobrecargado para balancear la carga automáticamente.

### Modelo mental: Selección de víctima y robo de tarea

Dado un trabajador solicitante `idleWorker` (ej. 1) y las colas de todos los hilos `queues`:

1. **Identifica a la víctima (`stealFrom`)**: Excluye al solicitante y las colas con menos de dos tareas. Elige la cola más larga; en empate, el índice menor.
2. **Roba la primera tarea disponible**: Se extrae el primer elemento del inicio de la cola de la víctima (`task = victimQueue[0]`).
3. **Rebalanceo**:
   - La cola de la víctima reduce su tamaño en 1.
   - La cola del solicitante recibe la tarea robada (su tamaño aumenta en uno).
   - Se devuelven los nuevos tamaños de todas las colas en `queueSizes`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "rebalance"`, las `queues` de los hilos y el índice `idleWorker`. Devolver de quién se robó la tarea, qué tarea fue robada y los nuevos tamaños de las colas.

#### Formato de Entrada

```json
{
  "op": "rebalance",
  "queues": [[0, 1, 2], [], [3]],
  "idleWorker": 1
}
```

#### Formato de Salida

```json
{
  "stealFrom": 0,
  "task": 0,
  "queueSizes": [2, 1, 1]
}
```

### Qué debes hacer paso a paso

1. **Encuentra la cola con mayor número de elementos**:
   - Itera sobre las candidatas descritas arriba y elige el índice con mayor `queue.length`, desempatando por índice menor. Llámalo `victimIdx`. Si no hay candidata, devuelve ambos campos de selección en `null` y los tamaños originales.
2. **Roba la tarea**:
   - `stolenTask = queues[victimIdx].shift()`.
   - `queues[idleWorker].push(stolenTask)`.
3. **Calcula los nuevos tamaños**:
   - `queueSizes = queues.map(q => q.length)`.
4. **Emite la salida**: Escribe `{"stealFrom": victimIdx, "task": stolenTask, "queueSizes": queueSizes}` en stdout.

### Criterios de aceptación

- ✅ Selecciona como víctima al hilo con mayor número de tareas pendientes.
- ✅ Transfiere la tarea al hilo ocioso.
- ✅ Reporta los tamaños de cola rebalanceados con exactitud.

## Reglas de selección

Excluye `idleWorker` de las víctimas. Solo una cola con al menos dos tareas permite robo: conserva una tarea para su dueño. Elige la cola más larga y, en empate, el índice menor. Si no hay candidata, devuelve `stealFrom: null`, `task: null` y los tamaños originales. El trabajador receptor puede tener tareas: el campo identifica al solicitante, no garantiza una cola vacía. Transfiere la primera tarea de la víctima al final de la cola receptora. Este comando modela la decisión; no prueba concurrencia real.
