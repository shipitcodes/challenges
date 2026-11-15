## Cuánto acierta y cuánto trabaja

Tu motor ya tiene las dos búsquedas: la exacta, que siempre acierta y calcula una distancia por vector, y la aproximada, que calcula pocas y a veces se equivoca. La pregunta de cualquier sistema real es **cuánto** se equivoca y **cuánto** ahorra con unos parámetros dados. En esta última etapa agregas `evaluate`, que corre un lote de consultas por ambos caminos y reporta las dos cosas con enteros exactos.

### Recall

Para una consulta, el **recall@k** es la fracción de los k vecinos exactos que la búsqueda aproximada también devolvió:

$$
\text{recall@}k = \frac{\left|\,\text{aproximados} \cap \text{exactos}\,\right|}{\left|\,\text{exactos}\,\right|}
$$

Sobre un lote se suman numeradores y denominadores. El comando imprime ambos enteros en lugar de una fracción decimal: `hits=382 total=400` es un recall de 0.955, sin reglas de redondeo de por medio.

### El comando `evaluate`

| Campo (en orden) | Valor                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------ |
| `queries`        | arreglo de 1 a 1000 vectores; cualquier elemento inválido responde `error invalid queries` |
| `k`              | entero de 1 a 10000                                                                        |
| `metric`         | `"euclidean"` o `"cosine"`                                                                 |
| `efSearch`       | entero de 1 a 10000, obligatorio                                                           |
| `filter`         | opcional, como en `search`                                                                 |

Después de los campos, el estado: primero cada consulta en orden (`error dimension mismatch: …`, `error zero vector`), después `error index not built` y `error metric mismatch: index uses <métrica>`.

Para cada consulta:

1. **Exacta**: los k mejores de la etapa 4 con el filtro (solo vectores vivos).
2. **Aproximada**: los resultados de la etapa 9 con el mismo `k`, `efSearch` y filtro.
3. `hits` suma cuántos ids de la aproximada están en la exacta; `total` suma cuántos resultados tiene la exacta (k, o menos si no hay suficientes elegibles); `visited` suma el `visited` de la aproximada; `scanned` suma cuántas distancias calculó la exacta, es decir, cuántos vectores eran elegibles.

Respuesta: `recall hits=<h> total=<t> visited=<v> scanned=<s>`.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[2,0]}
{"op":"upsert","id":"c","vector":[4,0]}
{"op":"upsert","id":"d","vector":[6,0]}
{"op":"upsert","id":"e","vector":[0,3]}
{"op":"upsert","id":"f","vector":[2,3]}
{"op":"upsert","id":"g","vector":[4,3]}
{"op":"upsert","id":"h","vector":[6,3]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":4,"seed":12}
{"op":"evaluate","queries":[[1,1],[5,2]],"k":3,"metric":"euclidean","efSearch":2}
{"op":"delete","id":"a"}
{"op":"delete","id":"f"}
{"op":"evaluate","queries":[[1,1],[5,2]],"k":3,"metric":"euclidean","efSearch":2}
{"op":"evaluate","queries":[[1,1]],"k":3,"metric":"cosine","efSearch":2}
```

```text
inserted a
inserted b
inserted c
inserted d
inserted e
inserted f
inserted g
inserted h
built nodes=8 layers=3 entry=f edges=31
recall hits=6 total=6 visited=20 scanned=16
deleted a
deleted f
recall hits=5 total=6 visited=20 scanned=12
error metric mismatch: index uses euclidean
```

Tras borrar `a` y `f`, la búsqueda exacta ya no los ve (`scanned` baja de 16 a 12) y la aproximada pierde un vecino: para la consulta `[1,1]` el haz de `max(2, 3) = 3` termina con `a`, `b` y `e`; la lápida `a` ocupa un lugar y `c` queda fuera.

### Lo que muestran los números

En la prueba con 1500 vectores de 8 dimensiones (`m = 8`, `efConstruction = 32`) y 40 consultas con k = 10, cada consulta exacta calcula 1500 distancias (`scanned=60000`). Al ampliar el haz, el recall sube y el trabajo también:

```chart
type: line
title: Recall@10 según efSearch (40 consultas, 1500 vectores)
unit: %
efSearch 10: 95.5
efSearch 20: 98.5
efSearch 40: 99.75
efSearch 100: 100
```

```chart
type: bar
title: Distancias calculadas por consulta
unit: distancias
exacta: 1500
efSearch 10: 120.4
efSearch 20: 170.8
efSearch 40: 256.3
efSearch 100: 456.4
```

Con un filtro que deja solo el 10 % de los vectores, el panorama cambia: con `efSearch = 100` el recall sube a 169 de 200, pero la búsqueda aproximada calcula 8963 distancias mientras que la exacta filtrada calcula 3000. Con filtros muy selectivos, recorrer los elegibles puede ser más barato que el grafo; por eso los motores reales eligen la estrategia según la selectividad.

### Cómo implementarlo

- `evaluate` no necesita algoritmos nuevos: reutiliza la búsqueda exacta y la aproximada. Haz que ambas devuelvan sus contadores (`scanned` y `visited`) además de los resultados.
- Valida **todas** las consultas antes de ejecutar ninguna, para que un error no deje resultados a medias.
- Compara por id: un resultado aproximado cuenta como acierto si su id aparece entre los exactos.

### Depuración

- `total` es mayor que lo esperado con k grande: suma la cantidad real de resultados exactos, no k.
- `scanned` no baja tras borrar o filtrar: cuenta solo los vectores elegibles que la búsqueda exacta evaluó.
- `hits` cuenta lápidas: la aproximada de la etapa 9 ya las excluye.
- Recibes `error index not built` cuando esperabas un error de dimensión: valida primero las consultas y después el índice.

### Criterios de aceptación

- Reporta aciertos, total, `visited` y `scanned` en un grafo pequeño.
- Un haz más amplio aumenta recall y trabajo.
- El filtro se aplica a la búsqueda exacta y a la aproximada.
- Los borrados salen de ambos lados y reducen `scanned`.
- `total` cuenta como máximo los vectores elegibles.
- `evaluate` exige un índice vigente con la misma métrica.
- Valida `queries`, `k`, `metric`, `efSearch` y `filter` antes del índice.
- Mide el recall de un índice coseno.
