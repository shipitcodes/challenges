## Filtrar antes de ordenar

Tu búsqueda exacta ya devuelve los k vecinos más cercanos de todo el almacén. En la práctica casi siempre se busca dentro de un subconjunto: "documentos en español", "código en Go", "productos disponibles". Para eso guardaste metadatos en la etapa 1. Ahora `search` acepta un **filtro** y solo considera los vectores que lo cumplen.

### El modelo

Un filtro es un objeto de pares clave–valor de texto, por ejemplo `{"kind":"code","lang":"go"}`. Un vector **cumple** el filtro si sus metadatos contienen **todas** las claves del filtro y cada valor es **idéntico**:

- Es una conjunción: todas las claves deben coincidir.
- Si al vector le falta una clave del filtro, no lo cumple.
- La comparación es de texto exacto: distingue mayúsculas, no recorta espacios y `""` es un valor válido.
- El filtro vacío `{}` lo cumplen todos los vectores.
- Se usan los metadatos vigentes: un `upsert` reemplaza los metadatos completos, y un `upsert` sin `metadata` deja el vector sin metadatos.

El filtro se aplica **antes** de elegir los k mejores: primero se descartan los candidatos que no lo cumplen y después se ordena y se corta. Por eso una búsqueda exacta filtrada devuelve k resultados siempre que existan k candidatos elegibles. Las demás reglas de candidatos siguen vigentes (con coseno se excluyen los vectores cero).

### Contrato

`search` recibe un campo opcional más, validado después de `mode`:

| Campo    | Valor                                          |
| -------- | ---------------------------------------------- |
| `filter` | opcional; objeto cuyos valores son todos texto |

Un filtro que no es objeto, o con algún valor que no es texto, responde `error invalid filter`. Como es un error de campo, se reporta antes que los errores de estado (dimensión o vector cero).

```jsonl
{"op":"upsert","id":"n1","vector":[0,0],"metadata":{"kind":"note","lang":"es"}}
{"op":"upsert","id":"c1","vector":[1,0],"metadata":{"kind":"code","lang":"go"}}
{"op":"upsert","id":"c2","vector":[3,0],"metadata":{"kind":"code","lang":"ts"}}
{"op":"upsert","id":"c3","vector":[0,4],"metadata":{"kind":"code","lang":"go"}}
{"op":"upsert","id":"p1","vector":[1,1]}
{"op":"search","vector":[0,0],"k":3,"metric":"euclidean","filter":{"kind":"code"}}
{"op":"search","vector":[0,0],"k":5,"metric":"euclidean","filter":{"kind":"code","lang":"go"}}
{"op":"search","vector":[1,1],"k":5,"metric":"euclidean","filter":{"owner":"ana"}}
{"op":"search","vector":[0,0],"k":1,"metric":"euclidean","filter":{"kind":3}}
```

```text
inserted n1
inserted c1
inserted c2
inserted c3
inserted p1
results 3 c1:1.000000 c2:3.000000 c3:4.000000
results 2 c1:1.000000 c3:4.000000
results 0
error invalid filter
```

### Cómo implementarlo

- Escribe una función "¿este id es elegible?" que reciba el filtro y la métrica. Reúne ahí todas las reglas de candidatos: el filtro y la exclusión de vectores cero con coseno. En la etapa 9 la reutilizarás sobre el índice aproximado.
- Recorre las claves del **filtro**, no las de los metadatos: lo que importa es que cada clave pedida exista y coincida.
- En Python, `meta.get(key) == value` funciona porque los valores siempre son texto; en TypeScript, usa `Object.hasOwn` para no confundir una clave ausente con una heredada.

### Depuración

- Un vector sin metadatos aparece con un filtro: una clave ausente nunca coincide.
- `Code` coincide con `code`: no normalices los valores.
- Tras un `upsert` sin `metadata`, el vector sigue cumpliendo el filtro anterior: el `upsert` reemplaza los metadatos completos.
- Recibes `error dimension mismatch` en lugar de `error invalid filter`: valida todos los campos antes del estado.

### Criterios de aceptación

- Filtra por una clave de metadatos.
- Exige que coincidan todas las claves del filtro.
- Excluye vectores que no tienen la clave.
- Un filtro vacío no excluye nada.
- Compara valores como cadenas exactas.
- Usa los metadatos vigentes tras un reemplazo.
- Combina filtro, coseno y k mayor que los elegibles.
- Rechaza filtros que no son objetos de texto.
