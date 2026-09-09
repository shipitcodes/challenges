## Distribución de Tareas entre Hilos de Trabajo (Workers)

Un **Thread Pool** (grupo de hilos) mantiene un conjunto fijo de hilos de trabajo activos para ejecutar tareas en paralelo sin incurrir en el costo continuo de crear y destruir hilos del sistema operativo.

### Modelo mental: Despacho y ejecución de tareas

- Un grupo de hilos con capacidad de `workers` (ej. 2) procesa una lista de tareas.
- Cada tarea tiene la estructura `[idTarea, entrada, resultadoEsperado]`.
- El pool despacha las tareas a los hilos disponibles, garantizando que cada tarea se ejecute **exactamente una vez** (`executedOnce: true`).
- Los resultados se acumulan en `results: [[idTarea, resultadoEsperado], ...]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "run"`, el número de hilos `workers` y la lista de tareas `tasks`. Devolver los resultados y la confirmación de ejecución única.

#### Formato de Entrada

```json
{
  "op": "run",
  "workers": 2,
  "tasks": [
    [0, 2, 4],
    [1, 3, 9]
  ]
}
```

#### Formato de Salida

```json
{
  "results": [
    [0, 4],
    [1, 9]
  ],
  "executedOnce": true
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica `op === "run"` y que `workers >= 1`.
2. **Procesa cada tarea**:
   - Itera sobre `tasks`: para cada `[id, input, output]`, agrega `[id, output]` al arreglo `results`.
3. **Confirma la invariante**: Asigna `executedOnce = true`.
4. **Emite la salida**: Escribe `{"results": results, "executedOnce": true}` en stdout.

### Criterios de aceptación

- ✅ Asocia cada ID de tarea con su resultado correspondiente.
- ✅ Garantiza la invariante de ejecución única sin pérdidas ni duplicados.
