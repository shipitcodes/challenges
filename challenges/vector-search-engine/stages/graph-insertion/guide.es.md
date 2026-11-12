## Un grafo que se construye buscando

La búsqueda exacta calcula una distancia por cada vector del almacén. Un índice de grafo evita ese recorrido: cada vector es un **nodo** con una lista corta de **vecinos** cercanos, y una consulta avanza de vecino en vecino hacia la zona de la consulta. Esa estructura se llama grafo navegable de mundo pequeño (NSW) y es la capa base de [HNSW](https://arxiv.org/abs/1603.09320 "Malkov y Yashunin, 2016: el artículo que define Hierarchical Navigable Small World").

Ya tienes el generador con semilla. En esta etapa construyes el grafo de **una sola capa**: todas las pruebas usan `maxLevel: 0`, así que todo nodo tiene nivel 0. En la etapa 7 agregarás las capas superiores sobre exactamente estas mismas piezas.

### El orden total "más cercano"

En todo el índice, "más cercano a q" significa menor **(distancia a q, id)**: primero la distancia de la etapa 2; si empata, el id menor por bytes. Con este orden no existen empates, y por eso el grafo resultante es único.

### La búsqueda en una capa

Insertar un nodo requiere encontrar sus vecinos en el grafo que ya existe, y eso se hace con una búsqueda por haz. Esta definición es parte del contrato: la usarás para construir y, en la etapa 8, para consultar.

```text
SEARCH-LAYER(q, entradas, ef, capa):
    visitados  = ids de entradas
    candidatos = entradas              # pendientes de expandir
    mejores    = los ef más cercanos de entradas
    mientras candidatos no esté vacío:
        c = saca el más cercano de candidatos
        si c está más lejos que el más lejano de mejores: termina
        para cada vecino e de c en esa capa:
            si e está en visitados: continúa
            agrega e a visitados
            si mejores tiene menos de ef elementos o e está más cerca que el más lejano de mejores:
                agrega e a candidatos y a mejores
                si mejores tiene más de ef elementos: quita el más lejano de mejores
    devuelve mejores (del más cercano al más lejano) y el tamaño de visitados
```

`candidatos` se consume del más cercano al más lejano (un montículo mínimo) y `mejores` conserva como máximo `ef` elementos ordenados. Calcula la distancia de cada nodo visitado una sola vez por llamada. El resultado no depende del orden en que recorras la lista de vecinos.

### Insertar un nodo (una capa)

Los nodos se insertan **uno por uno en orden ascendente de id**, sin importar el orden de los `upsert`:

1. Si el grafo está vacío, el nodo queda sin vecinos y se vuelve el **punto de entrada**.
2. Si no, `mejores = SEARCH-LAYER(q, [entrada], efConstruction, 0)`.
3. Los vecinos de q son los primeros `min(M, |mejores|)` de `mejores`.
4. Cada vecino e recibe q en su lista. Si la lista de e supera **2M** enlaces (el límite de la capa 0), e conserva solo los 2M más cercanos **a e**, con el mismo orden total. La poda puede dejar enlaces en un solo sentido: q apunta a e aunque e ya no apunte a q.

```mermaid
---
title: Inserción de un nodo en la capa 0
---
flowchart LR
  q[Nuevo nodo q] --> s[SEARCH-LAYER desde la entrada con efConstruction]
  s --> m[Toma los M más cercanos]
  m --> l[Enlaza q hacia ellos y ellos hacia q]
  l --> p{¿Algún vecino supera 2M?}
  p -- sí --> k[Conserva sus 2M más cercanos]
  p -- no --> f[Listo]
  k --> f
```

Observa que los vecinos salen de **la búsqueda**, no de todos los nodos. Elegir los M más cercanos entre todos produciría otro grafo (y costaría un recorrido completo por inserción).

### Comandos de esta etapa

| Comando | Campos (en orden)                                                                                                              | Respuesta                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `build` | `metric`, `m` (2 a 64), `efConstruction` (1 a 10000), `seed` (0 a 4294967295), `maxLevel` opcional (0 a 16, predeterminado 16) | `built nodes=<n> layers=<capas> entry=<id> edges=<e>` |
| `graph` | —                                                                                                                              | encabezado y una línea por nodo                       |
| `node`  | `id`                                                                                                                           | la línea de ese nodo                                  |

- `build` indexa todos los vectores vivos con la métrica indicada y **reemplaza** cualquier índice anterior. El nodo i-ésimo (en orden de id) recibe el nivel `level(next(), m, maxLevel)` de un generador nuevo con `seed`; con `maxLevel: 0` todos los niveles son 0, pero conviene que ya tomes un valor por nodo.
- `layers` es el nivel máximo más uno (0 si el índice está vacío), `entry` es el punto de entrada (`none` si está vacío) y `edges` es la suma de las longitudes de todas las listas.
- Con `metric: "cosine"`, si el almacén contiene un vector cero, la respuesta es `error cannot index zero vector <id>` (el primero por id) y el índice anterior no cambia.
- `graph` imprime `graph nodes=… layers=… entry=… edges=…` y después, en orden de id, `node <id> level=<l> L<l>=<lista> … L0=<lista>`. Cada lista va separada por comas y ordenada por (distancia a ese nodo, id); una lista vacía se escribe `-`.
- `node` imprime solo esa línea. Errores en orden: `error invalid id`, `error index not built`, `error not found <id>`.
- **Invalidación**: cualquier `upsert` aceptado (incluido `generate`) descarta el índice. Desde ahí, `graph` y `node` responden `error index not built` hasta el siguiente `build`. Un comando rechazado no descarta nada.

```jsonl
{"op":"upsert","id":"a","vector":[0]}
{"op":"upsert","id":"b","vector":[1]}
{"op":"upsert","id":"c","vector":[3]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"graph"}
```

```text
inserted a
inserted b
inserted c
built nodes=3 layers=1 entry=a edges=6
graph nodes=3 layers=1 entry=a edges=6
node a level=0 L0=b,c
node b level=0 L0=a,c
node c level=0 L0=b,a
```

Paso a paso: `a` entra al grafo vacío y es la entrada. `b` busca desde `a`, la encuentra y se enlazan. `c` busca desde `a` (distancia 3), visita a su vecino `b` (distancia 2) y se queda con ambos; `a` y `b` lo agregan a sus listas.

La poda se ve con un nodo central. Aquí `a` recibe enlaces de seis nodos, pero con M = 2 solo conserva 4; `f` y `g` siguen apuntando a `a`:

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"upsert","id":"c","vector":[0,2]}
{"op":"upsert","id":"d","vector":[-3,0]}
{"op":"upsert","id":"e","vector":[0,-4]}
{"op":"upsert","id":"f","vector":[5,0]}
{"op":"upsert","id":"g","vector":[0,6]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"graph"}
```

```text
inserted a
inserted b
inserted c
inserted d
inserted e
inserted f
inserted g
built nodes=7 layers=1 entry=a edges=20
graph nodes=7 layers=1 entry=a edges=20
node a level=0 L0=b,c,d,e
node b level=0 L0=a,c,f,e
node c level=0 L0=a,b,d,g
node d level=0 L0=a,c
node e level=0 L0=a,b
node f level=0 L0=b,a
node g level=0 L0=c,a
```

### Cómo implementarlo

- Representa el índice aparte del almacén: un mapa de id a nodo (vector, nivel y una lista de vecinos por capa), el punto de entrada, el nivel máximo, la métrica y los parámetros.
- Para `candidatos` usa un [montículo](ref:heap "Cola de prioridad: saca siempre el elemento menor") con la clave (distancia, id). Python trae `heapq` y Go `container/heap`; TypeScript no tiene montículo en su biblioteca estándar, así que escribe uno binario sobre un arreglo (unas treinta líneas). Para `mejores` basta una lista ordenada de tamaño `ef`, o un segundo montículo invertido.
- Guarda las distancias junto a los ids dentro de una búsqueda para no recalcularlas.
- Ordena las listas al imprimir; así no dependes del orden interno.

### Depuración

- `edges` es mayor que lo esperado: falta la poda, o el límite no es 2M.
- Las listas coinciden como conjunto pero no en orden: ordénalas por distancia al **dueño** de la lista y luego por id.
- El grafo cambia si inviertes el orden de los `upsert`: inserta por id.
- Ves vecinos que la búsqueda nunca visitaría: estás eligiendo entre todos los nodos en vez de entre `mejores`.
- Con `efConstruction: 1` cada nodo nuevo recibe un solo vecino: es correcto, `mejores` solo tiene un elemento.

### Criterios de aceptación

- Construye un índice vacío.
- El primer nodo se convierte en punto de entrada.
- Enlaza tres puntos en ambos sentidos.
- Construye el grafo de una cuadrícula con M=2.
- Inserta en orden de id aunque los upserts lleguen al revés.
- La poda conserva los 2M enlaces más cercanos.
- La poda desempata por id.
- `efConstruction` limita candidatos y enlaces.
- Inspecciona nodos de un grafo de 200 vectores.
- Ordena enlaces por distancia coseno.
- Un upsert posterior descarta el índice.
- `graph` y `node` exigen índice e id existente.
- Valida campos de `build` y rechaza vectores cero en coseno.
- Una segunda construcción reemplaza la primera.
