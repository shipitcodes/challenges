## Borrar sin romper el grafo

Tu índice ya responde consultas aproximadas. Pero un almacén real cambia: se borran documentos y se buscan subconjuntos con filtros. Quitar un nodo del grafo de verdad es caro, porque otros nodos dependen de él para llegar a zonas lejanas. Por eso los motores reales, como [hnswlib](https://github.com/nmslib/hnswlib "Implementación de referencia de HNSW en C++; su markDelete deja el nodo en el grafo"), usan **lápidas** (tombstones): el nodo borrado se queda en el grafo como ruta, pero nunca vuelve a aparecer en un resultado.

En esta etapa defines qué hacen `delete` y `filter` sobre el índice.

### Lápidas

- Un `delete` aceptado con un índice vigente borra el vector del almacén (como en la etapa 1) y **marca** su nodo en el índice. El índice sigue vigente.
- El nodo marcado conserva su nivel y sus listas, y otros nodos lo siguen enlazando. `SEARCH-LAYER` lo recorre y lo cuenta en `visited` como a cualquier otro. Si era el punto de entrada, sigue siéndolo.
- `graph` y `node` lo muestran con la palabra `deleted` después del nivel: `node f level=1 deleted L1=… L0=…`. `nodes` y `edges` no cambian.
- `get` responde `error not found` y la búsqueda exacta ya no lo considera, porque el vector salió del almacén.
- Un `delete` rechazado (`error not found`) no toca el índice.
- Un `upsert` sigue descartando el índice. El siguiente `build` indexa solo los vectores vivos: las lápidas desaparecen.

### Filtros después del haz

En el modo aproximado, `filter` se aplica **después** de la búsqueda en la capa 0:

1. `K-NN-SEARCH` se ejecuta igual que en la etapa 8, con un haz de `max(efSearch, k)` en la capa 0. Ni los filtros ni las lápidas cambian el recorrido.
2. Del haz final se quitan las lápidas y los nodos que no cumplen el filtro.
3. Los resultados son los primeros k que quedan, **aunque sean menos de k**.

Este post-filtro es la estrategia más simple y tiene un costo visible: si el filtro es selectivo, el haz se llena de candidatos que luego se descartan. La búsqueda exacta filtra **antes** de ordenar y siempre encuentra k si existen.

```jsonl
{"op":"upsert","id":"a","vector":[0,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"b","vector":[2,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"c","vector":[4,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"d","vector":[6,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"e","vector":[0,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"f","vector":[2,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"g","vector":[4,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"h","vector":[6,3],"metadata":{"row":"top"}}
{"op":"build","metric":"euclidean","m":2,"efConstruction":4,"seed":12}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","mode":"approximate","efSearch":3,"filter":{"row":"top"}}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","mode":"approximate","efSearch":8,"filter":{"row":"top"}}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","filter":{"row":"top"}}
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
results 0 visited=11
results 3 f:3.162278 g:3.162278 e:4.242641 visited=12
results 3 f:3.162278 g:3.162278 e:4.242641
```

Con `efSearch = 3` los tres mejores de la capa 0 están en la fila de abajo y el filtro los descarta todos. Con `efSearch = 8` el haz alcanza la fila de arriba.

Una lápida sigue sirviendo de puente. En el grafo de una capa de la etapa 8, `b` es el paso que lleva hacia `d`; después de borrarlo, la búsqueda todavía pasa por él:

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
{"op":"delete","id":"b"}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":3}
{"op":"node","id":"b"}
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
deleted b
results 1 d:3.605551 visited=8
node b level=0 deleted L0=g,e,d,f
```

Si tu implementación saltara las lápidas al recorrer, esta búsqueda no llegaría a `d`.

### Cómo implementarlo

- Guarda en el índice un conjunto de ids borrados. `delete` lo actualiza solo cuando hay índice.
- No cambies `SEARCH-LAYER`. El filtrado ocurre al final de la consulta aproximada, con la misma función "¿es elegible?" de la etapa 4 más la comprobación de lápida.
- Aplica el corte a k **después** de filtrar.

### Depuración

- Un id borrado aparece en los resultados: filtra el haz final por lápidas.
- La búsqueda deja de encontrar vecinos tras un borrado, o `visited` baja: estás saltando las lápidas durante el recorrido; deben seguir enrutando.
- Siempre obtienes k resultados con un filtro selectivo: estás filtrando durante el recorrido o ampliando el haz; el contrato filtra después.
- `graph` sigue mostrando `deleted` tras un nuevo `build`: reconstruye solo con los vectores vivos y empieza con un conjunto de borrados vacío.

### Criterios de aceptación

- Un nodo borrado queda en el grafo marcado como `deleted`.
- Las búsquedas nunca devuelven ids borrados.
- La búsqueda sigue pasando por un nodo borrado.
- Un punto de entrada borrado sigue iniciando la búsqueda.
- El filtro se aplica después del haz y puede dejar menos de k.
- Combina lápidas y filtros.
- Con todos los nodos borrados no devuelve nada pero sí visita.
- Reconstruir elimina las lápidas.
- Un borrado fallido no altera el índice.
- Un filtro selectivo en 1500 vectores necesita un haz más amplio.
