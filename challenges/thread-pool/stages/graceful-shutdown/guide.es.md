## Apagado Ordenado (Graceful Shutdown)

Al cerrar un servicio, el Thread Pool debe apagarse de forma ordenada (_graceful shutdown_): dejar de recibir nuevas tareas, permitir que las tareas en curso y las que ya estaban encoladas terminen limpiamente, y finalmente unir (_join_) los hilos de trabajo sin perder datos.

### Modelo mental: La secuencia de apagado

1. `"stop-accepting"`: Se rechaza cualquier nueva tarea entrante.
2. `"finish:<id>"`: Se completan primero las tareas que estaban actualmente ejecutándose (`running`).
3. `"finish:<id>"`: Se completan a continuación las tareas que ya estaban en cola (`queued`).
4. `"join-workers"`: Se envía la señal de terminación a los hilos de trabajo y se espera su cierre (`join`).
5. `lost: []`: Ninguna tarea se descarta ni se pierde.

### Tu objetivo en esta etapa

Generar la secuencia ordenada de eventos de cierre para las tareas en ejecución y en cola.

#### Formato de Entrada

```json
{
  "op": "shutdown",
  "queued": [1, 2],
  "running": [0]
}
```

#### Formato de Salida

```json
{
  "order": [
    "stop-accepting",
    "finish:0",
    "finish:1",
    "finish:2",
    "join-workers"
  ],
  "lost": []
}
```

### Qué debes hacer paso a paso

1. **Construye la lista `order`**:
   - Inicia con `"stop-accepting"`.
   - Para cada tarea `id` en `running`: agrega `"finish:" + id`.
   - Para cada tarea `id` en `queued`: agrega `"finish:" + id`.
   - Agrega al final `"join-workers"`.
2. **Garantiza la entrega**: Asigna `lost = []`.
3. **Emite la salida**: Escribe `{"order": order, "lost": []}` en stdout.

### Criterios de aceptación

- ✅ Completa tareas en ejecución antes de las encoladas.
- ✅ Cierra los hilos al final con `join-workers`.
- ✅ No pierde ninguna tarea (`lost: []`).
