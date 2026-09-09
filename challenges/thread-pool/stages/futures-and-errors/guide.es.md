## Futuros y Propagación de Errores (Join)

En aplicaciones reales, las tareas asíncronas devuelven un **Futuro** que permite esperar el resultado. Si una tarea lanza una excepción no controlada, el error no debe derrumbar el hilo de trabajo ni el pool completo, sino capturarse y propagarse al consumidor.

### Modelo mental: Partición de resultados exitosos y excepciones

Las tareas finalizan con un estado de resultado `outcomes: [[id, estado, valor], ...]`:

- Si el estado es `"ok"`: se almacena en `results: [[id, valor], ...]`.
- Si el estado es `"error"`: se almacena en `errors: [[id, mensajeError], ...]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "join"` y los resultados `outcomes`. Separar los resultados exitosos de los errores.

#### Formato de Entrada

```json
{
  "op": "join",
  "outcomes": [
    [0, "ok", 4],
    [1, "error", "boom"]
  ]
}
```

#### Formato de Salida

```json
{
  "results": [[0, 4]],
  "errors": [[1, "boom"]]
}
```

### Qué debes hacer paso a paso

1. **Inicializa listas**: `results = []`, `errors = []`.
2. **Clasifica cada resultado**:
   - Para cada `[id, status, val]` en `outcomes`:
     - Si `status === "ok"`: añade `[id, val]` a `results`.
     - Si `status === "error"`: añade `[id, val]` a `errors`.
3. **Emite la salida**: Escribe `{"results": results, "errors": errors}` en stdout.

### Criterios de aceptación

- ✅ Captura y aísla excepciones de tareas.
- ✅ Separa resultados exitosos de errores en campos dedicados.
