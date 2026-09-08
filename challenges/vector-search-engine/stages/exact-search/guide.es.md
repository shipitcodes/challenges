# La referencia correcta

Implementa `search` recorriendo todos los elementos. Recibe `vector`, `k`, `metric` y un `filter` opcional. El filtro conserva elementos cuyo metadata contiene todas las parejas clave-valor solicitadas mediante igualdad JSON.

Ordena por distancia ascendente y después por `id` en orden lexicográfico. Devuelve como máximo `k` objetos con solo `id` y `distance`. Reutiliza el redondeo a seis decimales.

Esta búsqueda O(n) será el oráculo para evaluar el índice aproximado: optimiza después de tener una referencia correcta.

## Criterios de aceptación

- `k` debe ser un entero positivo.
- Los empates son deterministas.
- Filtras antes de ordenar y limitar.
