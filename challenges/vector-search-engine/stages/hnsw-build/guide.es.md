## Capas para llegar rápido

Ya construyes una capa navegable con búsquedas por haz, enlaces en ambos sentidos y poda. El problema de una sola capa es el punto de partida: toda búsqueda empieza en el mismo nodo y debe cruzar el grafo a pasos cortos. HNSW agrega **capas superiores** cada vez más dispersas, como una red de autopistas sobre las calles: la consulta empieza arriba, donde pocos saltos cubren grandes distancias, y baja capa por capa hasta la capa 0, donde están todos los nodos.

En esta etapa activas los niveles: un nodo de nivel `l` aparece en las capas `0` a `l` y tiene una lista de vecinos en cada una.

### Niveles y punto de entrada

- El nodo i-ésimo en orden de id recibe `level(next(), m, maxLevel)` del generador de la etapa 5, creado de nuevo con la `seed` de `build`. Es exactamente la secuencia que imprime `levels` con la misma semilla y la misma `m`.
- El **punto de entrada** es el nodo cuyo nivel es el máximo del índice. Si un nodo nuevo tiene un nivel **mayor** que el máximo actual, pasa a ser la entrada. Si solo lo iguala, la entrada no cambia: gana el primero que llegó a ese nivel.

### Insertar un nodo de nivel l

```text
INSERT(q, l):
    si el índice está vacío:
        q tiene listas vacías en las capas 0..l; entrada = q; máximo = l; termina
    ep = [entrada]
    para capa desde máximo hasta l + 1, bajando:      # capas por encima de q
        ep = SEARCH-LAYER(q, ep, 1, capa)              # conserva solo el más cercano
    para capa desde min(máximo, l) hasta 0, bajando:
        mejores = SEARCH-LAYER(q, ep, efConstruction, capa)
        vecinos de q en capa = los primeros min(M, |mejores|) de mejores
        cada vecino e agrega q a su lista de esa capa
            y, si la lista supera su límite, conserva los más cercanos a e
        ep = mejores                                    # todo el haz entra a la capa siguiente
    si l > máximo: entrada = q; máximo = l
```

- El límite de una lista es **M** en las capas 1 o superiores y **2M** en la capa 0. Un nodo nuevo siempre elige como máximo M vecinos por capa.
- `SEARCH-LAYER` es la misma de la etapa 6. En el descenso usa `ef = 1`; al conectar usa `efConstruction` y recibe como entradas **todos** los elementos de `mejores` de la capa de arriba, no solo el más cercano.
- Las capas por encima del nivel de q solo sirven para orientarse: q no se enlaza en ellas.

```mermaid
---
title: Recorrido de una inserción por las capas
---
flowchart TD
  e[Entrada en la capa máxima] --> d[Capas por encima de l: SEARCH-LAYER con ef 1]
  d --> c[Capa min de máximo y l: SEARCH-LAYER con efConstruction]
  c --> k[Enlaza M vecinos y poda a M en capas altas o 2M en la capa 0]
  k --> n{¿Quedan capas debajo?}
  n -- sí --> c
  n -- no --> u[Si l supera el máximo, q es la nueva entrada]
```

### Ejemplo completo

Doce puntos en una cuadrícula irregular, `m = 3`, `efConstruction = 6`, semilla 2. El comando `levels` muestra los niveles que recibirá cada nodo en orden de id: `c` es el único de nivel 2 y por eso es la entrada; `d`, `f` e `i` tienen nivel 1.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[3,1]}
{"op":"upsert","id":"c","vector":[6,0]}
{"op":"upsert","id":"d","vector":[9,1]}
{"op":"upsert","id":"e","vector":[1,4]}
{"op":"upsert","id":"f","vector":[4,5]}
{"op":"upsert","id":"g","vector":[7,4]}
{"op":"upsert","id":"h","vector":[10,5]}
{"op":"upsert","id":"i","vector":[0,8]}
{"op":"upsert","id":"j","vector":[3,9]}
{"op":"upsert","id":"k","vector":[6,8]}
{"op":"upsert","id":"l","vector":[9,9]}
{"op":"levels","seed":2,"m":3,"count":12}
{"op":"build","metric":"euclidean","m":3,"efConstruction":6,"seed":2}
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
inserted h
inserted i
inserted j
inserted k
inserted l
levels 0 0 2 1 0 1 0 0 1 0 0 0
built nodes=12 layers=3 entry=c edges=70
graph nodes=12 layers=3 entry=c edges=70
node a level=0 L0=b,e,c,d
node b level=0 L0=a,c,e,f,d,i
node c level=2 L2=- L1=d,f,i L0=b,d,g,f,a,e
node d level=1 L1=c,f,i L0=c,g,h,b,a
node e level=0 L0=f,b,a,i,j,c
node f level=1 L1=i,c,d L0=e,g,k,b,j,i
node g level=0 L0=f,h,d,c,k,l
node h level=0 L0=g,d,l,f
node i level=1 L1=f,c,d L0=j,e,f,b
node j level=0 L0=i,k,f,e
node k level=0 L0=j,l,f,g
node l level=0 L0=k,h,g
```

Fíjate en tres detalles: la capa 2 solo contiene a `c`, así que su lista es `-`; en la capa 1 ninguna lista pasa de 3 enlaces; en la capa 0 varias llegan a 6 (2M).

Con `maxLevel: 1` el mismo conjunto queda con dos capas: `c` baja a nivel 1 y el grafo cambia. Con otra semilla cambian los niveles, la entrada y los enlaces.

### Cómo implementarlo

- Reutiliza `SEARCH-LAYER` y la poda de la etapa 6; lo nuevo son los bucles por capa y la actualización de la entrada.
- Guarda un arreglo de listas por nodo, indexado por capa (`l + 1` listas para un nodo de nivel `l`).
- La prueba más grande indexa 1500 vectores de 8 dimensiones con `m = 8` y `efConstruction = 32`. Evita operaciones que recorran todo el índice dentro de una inserción (buscar en listas con un recorrido lineal del almacén, ordenar todos los nodos…). Una implementación directa en Python tarda unos segundos.

### Depuración

- `entry` no coincide: un nodo que **iguala** el nivel máximo no reemplaza la entrada.
- Las listas de capas altas tienen más de M enlaces: el límite de la capa 0 (2M) solo aplica a la capa 0.
- Las capas altas coinciden pero la capa 0 no: al bajar de capa, pasa todo `mejores` como entradas, no solo el primero.
- Los niveles no coinciden con `levels`: inserta en orden de id y toma un valor del generador por nodo, incluido el primero.
- Compara tu salida con `graph` en el ejemplo de doce nodos antes de pasar a los datos generados: las diferencias pequeñas se depuran mejor ahí.

### Criterios de aceptación

- Los niveles de los nodos siguen la secuencia de la semilla.
- Un empate en el nivel máximo conserva el primer punto de entrada.
- Un nodo por encima del nivel máximo pasa a ser la entrada.
- `maxLevel` limita el número de capas.
- Capas superiores con M enlaces y capa 0 con 2M.
- Otra semilla produce otro grafo.
- Construye un grafo por capas de 300 vectores.
- Construye un grafo por capas de 1500 vectores.
- Construye un grafo por capas con coseno.
- Reconstruir con los mismos parámetros reproduce el grafo.
