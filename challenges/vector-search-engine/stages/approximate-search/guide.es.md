## Búsqueda Aproximada (Approximate Nearest Neighbor - ANN) y Evaluación de Recall

La búsqueda aproximada navega el grafo HNSW explorando los vecinos más prometedores con un tamaño de haz de búsqueda (`efSearch`), logrando resultados casi idénticos a la búsqueda exacta en una fracción del tiempo.

### Modelo mental: Navegación de grafo y métrica de Recall

1. **Búsqueda aproximada (`mode: "approximate"`)**:
   - Requiere que el índice esté construido previamente. Si no ha sido construido, retorna:
     `{"error": "build the index before approximate search"}`.
   - Navega el grafo visitando nodos guiado por distancias mínimas, acotado por `efSearch`.
   - Devuelve los resultados y la cantidad de nodos examinados en `visited`:
     `{"results": [...], "visited": totalNodosVisitados}`.
2. **Evaluación de calidad (`op: "evaluate"`)**:
   - Para un conjunto de `queries`, compara los resultados aproximados con los resultados de búsqueda exacta para calcular el **Recall**:
     $$\text{Recall} = \frac{|\text{resultados aproximados} \cap \text{resultados exactos}|}{k}$$
   - Devuelve `{"recall": promedioRecall, "queries": totalQueries}`.

### Tu objetivo en esta etapa

Soportar `search` con `mode: "approximate"`, validar el estado del índice y calcular el recall con `evaluate`.

#### Formato de Entrada

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"upsert","id":"c","vector":[2,0]}
{"op":"build","m":2,"seed":1}
{"op":"search","vector":[0.1,0],"k":2,"metric":"euclidean","mode":"approximate","efSearch":3}
```

#### Formato de Salida

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"ok":true,"id":"c"}
{"built":true,"nodes":3,"m":2,"seed":1}
{"results":[{"id":"a","distance":0.1},{"id":"b","distance":0.9}],"visited":3}
```

### Qué debes hacer paso a paso

1. **Valida el estado del índice**: Si `mode === "approximate"` y el índice no está construido, retorna `{"error": "build the index before approximate search"}`.
2. **Navega el grafo**:
   - Explora nodos ordenados por distancia, manteniendo una lista de candidatos de tamaño `efSearch`.
   - Cuenta el número total de nodos únicos visitados en `visited`.
3. **Maneja `op: "evaluate"`**:
   - Ejecuta cada query tanto de forma exacta como aproximada.
   - Calcula el recall como la fracción de vecinos coincidentes en el top-$k$.
   - Emite `{"recall": promedio, "queries": queries.length}`.

### Criterios de aceptación

- ✅ Exige índice construido para búsquedas aproximadas.
- ✅ Reporta `results` y contador `visited`.
- ✅ Calcula el recall experimental en el comando `evaluate`.
