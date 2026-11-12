## Consultar el grafo en lugar de recorrerlo

Ya construyes el grafo HNSW completo y puedes inspeccionarlo con `graph`. Ahora lo usas para lo que existe: responder consultas calculando **muchas menos distancias** que la búsqueda exacta. A cambio, la respuesta es **aproximada**: con un haz estrecho el recorrido puede quedarse en un mínimo local y no ver al vecino verdadero.

### La consulta aproximada

```text
K-NN-SEARCH(q, k, efSearch):
    si el índice está vacío: resultados vacíos, visited = 0
    ep = [entrada]; visited = 0
    para capa desde máximo hasta 1, bajando:
        ep, v = SEARCH-LAYER(q, ep, 1, capa);   visited = visited + v
    mejores, v = SEARCH-LAYER(q, ep, max(efSearch, k), 0);   visited = visited + v
    resultados = los primeros k de mejores
```

- Las capas superiores se cruzan con un haz de 1: solo sirven para llegar cerca.
- En la capa 0 el haz mide `max(efSearch, k)`: nunca menos que los resultados pedidos.
- **`visited`** es la suma, sobre todas las llamadas a `SEARCH-LAYER` de la consulta, del tamaño de su conjunto de visitados (las entradas cuentan). Equivale al número de distancias que calcula la consulta si cada llamada calcula cada distancia una sola vez. Un nodo que aparece en dos capas cuenta en ambas.

Compara: la búsqueda exacta calcula una distancia por vector. En la prueba con 1500 vectores de 8 dimensiones, una consulta con `efSearch = 16` calcula 148.

```chart
type: bar
title: Distancias calculadas por una consulta sobre 1500 vectores
unit: distancias
búsqueda exacta: 1500
HNSW con efSearch 16: 148
```

### Contrato

`search` con `"mode":"approximate"` usa el índice. Los campos se validan en este orden: `vector`, `k`, `metric`, `mode`, `efSearch` (obligatorio en este modo, entero de 1 a 10000), `filter`. En modo exacto `efSearch` se ignora. Después de los campos, el estado:

1. `error dimension mismatch: expected <d>, got <n>`.
2. `error zero vector` con coseno y consulta cero.
3. `error index not built` si no hay índice (nunca se construyó o un `upsert` lo descartó).
4. `error metric mismatch: index uses <métrica>` si `metric` no es la del índice. La búsqueda exacta sigue disponible con cualquier métrica.

Respuesta: la misma línea `results` de la búsqueda exacta seguida de ` visited=<v>`. Un índice vacío responde `results 0 visited=0`. Los filtros sobre el índice llegan en la etapa 9; hasta entonces las pruebas no combinan `filter` con el modo aproximado.

### Un mínimo local

![Grafo de ocho puntos: desde la entrada a, un haz de 1 se detiene en f; uno de 3 pasa por b y llega a d, el vecino más cercano de q](assets/local-minimum.svg "Mínimo local: el haz de 1 se queda en f; el de 3 alcanza d")

```jsonl
{"op":"upsert","id":"a","vector":[0,1]}
{"op":"upsert","id":"b","vector":[4,5]}
{"op":"upsert","id":"c","vector":[9,9]}
{"op":"upsert","id":"d","vector":[8,3]}
{"op":"upsert","id":"e","vector":[7,8]}
{"op":"upsert","id":"f","vector":[1,1]}
{"op":"upsert","id":"g","vector":[3,5]}
{"op":"upsert","id":"h","vector":[8,6]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":1}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":3}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean"}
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
built nodes=8 layers=1 entry=a edges=24
results 1 f:5.099020 visited=5
results 1 d:3.605551 visited=8
results 1 d:3.605551
```

Con `efSearch = 1`: la búsqueda empieza en `a` (distancia 6.08) y visita sus vecinos `f` (5.10), `b` (5.39) y `c` (9.49); `f` reemplaza a `a` como mejor. Al expandir `f` solo encuentra a `g` (5.83), que no mejora; los demás ya estaban visitados. Termina con `f` tras visitar `a`, `f`, `b`, `c` y `g`: `visited=5`. Con `efSearch = 3`, `b` cabe en el haz, se expande y descubre a `d`, el vecino real.

### Cómo implementarlo

- La consulta reutiliza `SEARCH-LAYER` sin cambios: la novedad es el descenso, el ancho `max(efSearch, k)` y la suma de `visited`.
- Haz que `SEARCH-LAYER` devuelva el tamaño de su conjunto de visitados además del haz.
- El índice guarda la métrica con que se construyó; compárala con la de la consulta antes de buscar.

### Depuración

- `visited` es menor que lo esperado: suma también las llamadas de las capas superiores y cuenta las entradas de cada llamada.
- `visited` es un poco mayor: estás contando nodos repetidos dentro de una misma llamada; usa el conjunto de visitados.
- Con `k` mayor que `efSearch` obtienes menos de k resultados: el haz de la capa 0 es `max(efSearch, k)`.
- Tu resultado aproximado siempre coincide con el exacto y `visited` es igual al número de nodos: estás recorriendo todo el índice en lugar del grafo.
- `error index not built` tras un `generate`: es correcto, `generate` también descarta el índice.

### Criterios de aceptación

- Con un haz amplio coincide con la búsqueda exacta.
- Un haz de 1 se detiene en un mínimo local.
- `visited` suma los visitados de cada capa.
- La capa 0 usa `max(efSearch, k)`.
- Con k mayor que el índice devuelve todos los nodos alcanzables.
- Un índice vacío responde `results 0 visited=0`.
- En 1500 vectores calcula muchas menos distancias que un recorrido completo.
- Con `efSearch` igual a k se pierden algunos vecinos reales.
- Exige un índice vigente.
- La métrica de la consulta debe coincidir con la del índice.
- `efSearch` es obligatorio en modo aproximado e ignorado en exacto.
- Busca de forma aproximada en un índice coseno.
