## Búsqueda Exacta K-NN (K-Nearest Neighbors con Filtros)

La búsqueda exacta K-NN calcula la distancia entre el vector de consulta y **todos** los vectores almacenados (escaneo lineal o _brute-force_), devolviendo los $k$ más cercanos. También soporta filtrado por metadatos.

### Modelo mental: Escaneo lineal, filtrado y desempate

1. **Filtro de metadatos (`filter` opcional)**: Si se especifica un filtro (ej. `{"kind": "code"}`), solo se consideran los vectores cuyos metadatos contengan las claves y valores coincidentes.
2. **Cálculo de distancias**: Se calcula la distancia de cada candidato respecto al vector de consulta (`vector`).
3. **Ordenamiento**:
   - Orden principal: distancia ascendente (más cercanos primero).
   - Desempate: identificador `id` alfabético ascendente (`a.id.localeCompare(b.id)`).
4. **Corte K**: Se toman los primeros $k$ elementos: `results: [{"id": id, "distance": dist}, ...]`.

### Tu objetivo en esta etapa

Implementar `op: "search"` sobre los vectores almacenados, aplicando filtros y ordenamiento con desempate por ID.

#### Formato de Entrada

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[3,4]}
{"op":"upsert","id":"c","vector":[1,1]}
{"op":"search","vector":[0,1],"k":2,"metric":"euclidean"}
```

#### Formato de Salida

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"ok":true,"id":"c"}
{"results":[{"id":"a","distance":1},{"id":"c","distance":1}]}
```

### Qué debes hacer paso a paso

1. **Filtra candidatos**: Si viene el campo `filter`, descarta registros que no cumplan los pares clave/valor del filtro.
2. **Calcula distancias**: Evalúa la métrica solicitada (`euclidean` o `cosine`) para cada candidato.
3. **Ordena la lista**:
   ```js
   candidatos.sort((x, y) => {
     if (x.distance !== y.distance) return x.distance - y.distance;
     return x.id.localeCompare(y.id);
   });
   ```
4. **Emite la salida**: Toma los primeros `k` y escribe `{"results": topK}` en stdout.

### Criterios de aceptación

- ✅ Devuelve los $k$ vecinos más cercanos según la métrica indicada.
- ✅ Desempata por ID alfabético cuando las distancias son idénticas.
- ✅ Aplica filtros de metadatos de forma estricta.
