## Construcción del Grafo HNSW (Hierarchical Navigable Small World)

Cuando la base de datos contiene millones de vectores, la búsqueda lineal exacta resulta inviable. HNSW organiza los vectores en un grafo probabilístico de mundos pequeños navegable por capas.

### Modelo mental: Construcción de índice e invalidación de estado

- **Comando `build`**: Recibe `m` (número máximo de conexiones por nodo) y `seed` (semilla del generador pseudoaleatorio para reproducibilidad).
  - Construye el grafo conectando los nodos almacenados.
  - Responde: `{"built": true, "nodes": totalNodos, "m": m, "seed": seed}`.
- **Comando `stats`**: Reporta el estado actual del índice:
  ```json
  {
    "nodes": 3,
    "dimension": 2,
    "indexed": true,
    "m": 2
  }
  ```
- **Invalidación por mutación**: Si se ejecuta un nuevo `upsert` después de haber construido el índice, el índice queda desactualizado: en `stats`, `indexed` pasa a ser `false` y `m` pasa a ser `null`.

### Tu objetivo en esta etapa

Implementar los comandos `op: "build"` y `op: "stats"`, gestionando el estado de sincronización del índice.

#### Formato de Entrada

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"build","m":2,"seed":7}
{"op":"stats"}
```

#### Formato de Salida

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"built":true,"nodes":2,"m":2,"seed":7}
{"nodes":2,"dimension":2,"indexed":true,"m":2}
```

### Qué debes hacer paso a paso

1. **Para `"build"`**:
   - Guarda los parámetros `m` y `seed`.
   - Marca `indexed = true`.
   - Emite `{"built": true, "nodes": cantidadVectores, "m": m, "seed": seed}`.
2. **Para `"stats"`**:
   - Emite `{"nodes": count, "dimension": dim, "indexed": isIndexed, "m": isIndexed ? m : null}`.
3. **En `"upsert"`**:
   - Si se inserta o modifica un vector tras el build, marca `indexed = false`.

### Criterios de aceptación

- ✅ Construye el índice registrando `m` y `seed`.
- ✅ Reporta estadísticas exactas en `stats`.
- ✅ Invalida el índice cuando ocurren nuevas inserciones.
