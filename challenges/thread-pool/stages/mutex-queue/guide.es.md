## Secciones Críticas y Mutex (Exclusión Mutua)

Para proteger estructuras de datos compartidas en memoria, se utiliza un cerrojo de exclusión mutua (**Mutex**). Una buena práctica de concurrencia dicta mantener las secciones críticas tan breves como sea posible: solo se bloquea lo estrictamente necesario.

### Modelo mental: Operaciones bloqueadas vs no bloqueadas

- **Operaciones dentro del cerrojo (`locked`)**:
  - `"dequeue"`: Extraer la tarea de la cola compartida (modifica la lista enlazada).
  - `"state-update"`: Modificar los contadores de estado global del pool.
- **Operaciones fuera del cerrojo (`unlocked`)**:
  - `"execute"`: Ejecutar la función de la tarea. La ejecución de la tarea **nunca** debe retener el mutex, ya que bloquearía a todos los demás hilos de trabajo impidiendo el paralelismo.

### Tu objetivo en esta etapa

Clasificar las operaciones en bloqueadas y no bloqueadas para garantizar alto rendimiento concurrente.

#### Formato de Entrada

```json
{
  "op": "critical-sections",
  "tasks": 3
}
```

#### Formato de Salida

```json
{
  "locked": ["dequeue", "state-update"],
  "unlocked": ["execute"]
}
```

### Qué debes hacer paso a paso

1. **Identifica operaciones críticas**:
   - `locked = ["dequeue", "state-update"]`.
   - `unlocked = ["execute"]`.
2. **Emite la salida**: Escribe `{"locked": locked, "unlocked": unlocked}` en stdout.

### Criterios de aceptación

- ✅ Mantiene `dequeue` y `state-update` dentro de la sección crítica.
- ✅ Mantiene la ejecución de tareas (`execute`) fuera del cerrojo.
