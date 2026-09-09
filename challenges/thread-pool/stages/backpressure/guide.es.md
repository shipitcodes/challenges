## Contrapresión y Límites de Cola (Backpressure)

Si los productores envían tareas más rápido de lo que los hilos pueden procesarlas, una cola sin límite causará agotamiento de memoria (_OutOfMemory_). El mecanismo de **contrapresión (backpressure)** rechaza nuevas tareas cuando la cola alcanza su capacidad máxima (`capacity`).

### Modelo mental: Capacidad máxima y rechazo

- Si la cantidad de tareas en cola (`queued`) es menor que la capacidad (`capacity`):
  - La tarea es aceptada: `{"accepted": true}`.
- Si la cola ya está llena (`queued >= capacity`):
  - La tarea es rechazada: `{"accepted": false, "reason": "full"}`.

### Tu objetivo en esta etapa

Evaluar si una nueva tarea puede ser admitida en el grupo de hilos.

#### Formato de Entrada

```json
{
  "op": "try-submit",
  "capacity": 2,
  "queued": 2
}
```

#### Formato de Salida

```json
{
  "accepted": false,
  "reason": "full"
}
```

### Qué debes hacer paso a paso

1. **Compara la cola con la capacidad**:
   - Si `queued < capacity`: retorna `{"accepted": true}`.
   - Si `queued >= capacity`: retorna `{"accepted": false, "reason": "full"}`.
2. **Emite la salida**: Escribe el objeto JSON en stdout.

### Criterios de aceptación

- ✅ Acepta tareas cuando hay espacio en la cola.
- ✅ Aplica contrapresión rechazando tareas con `reason: "full"` cuando la cola está saturada.
