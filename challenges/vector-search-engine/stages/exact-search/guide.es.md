## La referencia exacta: recorrer todo el almacén

Ya guardas vectores y sabes medir distancias. Ahora agregas la consulta central de un buscador: dado un vector de consulta, devolver los **k vecinos más cercanos** (k-NN). En esta etapa lo haces de la forma más simple y confiable: calculas la distancia a **todos** los vectores. Esta búsqueda exacta será la vara con la que medirás el índice aproximado al final del proyecto.

### El modelo

1. Los candidatos son todos los vectores vivos del almacén. Con la métrica coseno, los vectores cero almacenados **no** son candidatos (su distancia no está definida).
2. Calcula la distancia de la consulta a cada candidato con la función de la etapa 2.
3. Ordena por la clave **(distancia, id)**: primero la distancia ascendente; si dos distancias son idénticas, el id menor va primero.
4. Devuelve los primeros k. Si hay menos de k candidatos, devuelve todos.

El id se compara **byte por byte** (orden ASCII), no según el idioma: `-x` < `.x` < `B` < `_x` < `a10` < `a9` < `b`. En Python y Go la comparación normal de cadenas ya hace esto; en TypeScript también lo hacen `<` y `>`, pero [localeCompare](https://developer.mozilla.org/es/docs/Web/JavaScript/Reference/Global_Objects/String/localeCompare "Compara según las reglas de un idioma, no por código") no.

### El comando `search`

| Campo (en orden) | Valor                                                                             |
| ---------------- | --------------------------------------------------------------------------------- |
| `vector`         | la consulta, con las reglas de vector de la etapa 1                               |
| `k`              | entero de 1 a 10000                                                               |
| `metric`         | `"euclidean"` o `"cosine"`                                                        |
| `mode`           | opcional; `"exact"` (predeterminado). El modo `"approximate"` llega en la etapa 8 |

Respuesta: `results <n>` seguido de `n` pares `<id>:<distancia>` separados por espacios, con la distancia en seis decimales. Sin candidatos: `results 0`.

Errores, en este orden: primero los campos (`error invalid vector`, `error invalid k`, `error invalid metric`, `error invalid mode`); después el estado:

- `error dimension mismatch: expected <d>, got <n>` si el almacén ya tiene dimensión y la consulta tiene otra longitud. Si el almacén nunca tuvo dimensión, no hay con qué comparar y la respuesta es `results 0`.
- `error zero vector` si la métrica es coseno y la consulta es el vector cero.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[5,5]}
{"op":"upsert","id":"c","vector":[2,1]}
{"op":"upsert","id":"d","vector":[-3,0]}
{"op":"search","vector":[1,1],"k":2,"metric":"euclidean"}
{"op":"search","vector":[1,1],"k":10,"metric":"euclidean"}
{"op":"search","vector":[1,1,1],"k":1,"metric":"euclidean"}
{"op":"search","vector":[1,1],"k":0,"metric":"euclidean"}
```

```text
inserted a
inserted b
inserted c
inserted d
results 2 c:1.000000 a:1.414214
results 4 c:1.000000 a:1.414214 d:4.123106 b:5.656854
error dimension mismatch: expected 2, got 3
error invalid k
```

Con coseno el orden cambia, porque solo importa la dirección:

```jsonl
{"op":"upsert","id":"z","vector":[0,0]}
{"op":"upsert","id":"a","vector":[1,0]}
{"op":"upsert","id":"b","vector":[0,1]}
{"op":"search","vector":[1,1],"k":3,"metric":"cosine"}
{"op":"search","vector":[1,1],"k":3,"metric":"euclidean"}
```

```text
inserted z
inserted a
inserted b
results 2 a:0.292893 b:0.292893
results 3 a:1.000000 b:1.000000 z:1.414214
```

### Cómo implementarlo

- Recorre el mapa, calcula una lista de pares (distancia, id) y ordénala con un comparador de dos niveles ([ordenamiento](ref:sort "Ordena una lista con una clave o un comparador")). Toma los primeros k.
- Ordenar todo cuesta $O(n \log n)$; un montículo de tamaño k cuesta $O(n \log k)$. Ambos sirven aquí: lo importante es el orden exacto del resultado.
- Compara las distancias como números de punto flotante, tal como las calcula la etapa 2. Dos distancias empatan solo si sus valores son idénticos; en ese caso decide el id.
- Las búsquedas leen el estado actual: un `upsert` que reemplaza un vector o un `delete` cambian las consultas siguientes.

### Depuración

- `a10` aparece después de `a9` en tu salida y antes en la esperada: estás comparando por idioma o por número; compara bytes.
- Te sobran resultados con coseno: excluye los vectores cero almacenados.
- Recibes `results 0` donde esperabas un error de dimensión: el almacén conserva la dimensión aunque esté vacío (etapa 1).
- Las distancias empatadas salen en el orden de inserción: el desempate es por id, no por llegada.

### Criterios de aceptación

- Encuentra los k vecinos euclidianos más cercanos.
- Ordena empates de distancia por id.
- Compara ids por bytes, no por idioma.
- Devuelve todo si k supera el número de vectores.
- Responde `results 0` sin candidatos.
- Ordena por ángulo con coseno y por posición con euclidiana.
- Excluye vectores cero almacenados en coseno.
- Rechaza una consulta cero con coseno.
- Rechaza consultas de otra dimensión.
- Valida `vector`, `k`, `metric` y `mode` en orden.
- Refleja reemplazos y borrados en búsquedas posteriores.
- Acepta `mode` `exact` como valor predeterminado explícito.
