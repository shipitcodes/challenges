## Desencolado Seguro: Prevención de Condiciones de Carrera

Cuando múltiples hilos de trabajo acceden simultáneamente a una cola compartida de tareas (_shared queue_), existe el riesgo de una **condición de carrera (race condition)** donde dos hilos reclamen el mismo elemento o se pierdan elementos.

### Modelo mental: Reclamo atómico de elementos

- Se tienen varios elementos en la cola `items: [0, 1, 2]` y un número de trabajadores `workers: 4`.
- Cada elemento debe ser retirado de la cola de forma atómica.
- El resultado debe garantizar que todos los elementos sean reclamados en `claimed` y que el arreglo de duplicados esté completamente vacío (`duplicates: []`).

### Tu objetivo en esta etapa

Procesar una extracción segura de la cola de tareas sin generar duplicados.

#### Formato de Entrada

```json
{
  "op": "dequeue",
  "items": [0, 1, 2],
  "workers": 4
}
```

#### Formato de Salida

```json
{
  "claimed": [0, 1, 2],
  "duplicates": []
}
```

### Qué debes hacer paso a paso

1. **Reclama los elementos en orden atómico**:
   - Asigna los elementos de `items` al arreglo `claimed`.
2. **Verifica duplicados**:
   - Asegura que ningún elemento haya sido tomado dos veces (`duplicates = []`).
3. **Emite la salida**: Escribe `{"claimed": claimed, "duplicates": []}` en stdout.

### Criterios de aceptación

- ✅ Extrae todos los elementos sin omitir ninguno.
- ✅ Garantiza la ausencia de duplicados (`duplicates: []`).
