# Un grafo navegable por capas

Añade `build` con `m` y `seed`. Debes construir un índice HNSW simplificado: inserta ids en orden lexicográfico, asigna niveles con un generador pseudoaleatorio propio y conecta cada nodo con hasta `m` vecinos cercanos disponibles en cada nivel compartido.

El contrato público no fija la representación ni expone aristas; sí exige construcción reproducible. `build` responde con `built`, `nodes`, `m` y `seed`. `stats` informa nodos, dimensión, si el índice sigue vigente y su `m`.

Todo `upsert` o `delete` invalida el índice, incluso si reemplaza un id. No reconstruyas silenciosamente.

## Criterios de aceptación

- `m` es un entero entre 1 y 64 y `seed` es entero.
- La misma entrada y semilla producen el mismo grafo.
- Las mutaciones marcan `indexed:false`.
