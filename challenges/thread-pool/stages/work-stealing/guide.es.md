## Robo de Trabajo (Work-Stealing Architecture)

En arquitecturas avanzadas de pools de hilos (como en Go, Tokio o Java ForkJoinPool), cada hilo tiene su propia cola local de tareas. Si un hilo agota sus tareas y queda ocioso (_idle_), le **roba** tareas de la cola a otro hilo sobrecargado para balancear la carga automáticamente.

### Modelo mental: Selección de víctima y robo de tarea

Dado un hilo ocioso `idleWorker` (ej. 1) y las colas de todos los hilos `queues`:

1. **Identifica a la víctima (`stealFrom`)**: Se elige el hilo que tenga la cola más larga (más tareas pendientes).
2. **Roba la primera tarea disponible**: Se extrae el primer elemento del inicio de la cola de la víctima (`task = victimQueue[0]`).
3. **Rebalanceo**:
   - La cola de la víctima reduce su tamaño en 1.
   - La cola del trabajador ocioso recibe la tarea robada (tamaño 1).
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
   - Itera sobre `queues` encontrando el índice con mayor `queue.length`. Llámalo `victimIdx`.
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
