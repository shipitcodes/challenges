## Leer muchas claves a la vez

Ya respondes búsquedas puntuales leyendo como mucho un bloque por tabla y saltando tablas con un filtro de Bloom. El almacenamiento ordenado tiene otra gran ventaja sobre una tabla hash: las **consultas por rango**. `scan` lista las claves vivas de un rango en orden de clave. Como las versiones de las claves de un rango están repartidas entre la memtable y varias tablas, un escaneo es una **fusión**: de cada clave muestra solo la versión más reciente y oculta las claves cuya versión más reciente es un tombstone.

## El comando `scan`

```text
scan                  todas las claves vivas
scan <inicio>         claves vivas ≥ inicio
scan <inicio> <fin>   claves vivas ≥ inicio y < fin
```

El rango es **semiabierto**: incluye `inicio` y excluye `fin`. Ninguno de los dos límites tiene que existir como clave. La respuesta es una línea por clave viva en orden de bytes, `<clave> <valor>`, seguida de `end <cantidad>`:

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
kv data <<'EOF'
put d 4
put e 5
scan b d
scan aa c
EOF
```

La primera sesión no vuelca nada (tres claves), la segunda vuelca `a … d` a una tabla y deja `e` en la memtable, y ambos escaneos los combinan:

```text
ok
ok
ok
ok
ok
b 2
c 3
end 2
b 2
end 1
```

Reglas:

- Si `inicio ≥ fin`, o nada cae en el rango, la respuesta es solo `end 0`.
- Los argumentos siguen la gramática de siempre: más de dos claves, o una clave vacía (`scan a␠`), responden `error bad arguments`.
- Los escaneos **no** modifican `blocks_read` ni `bloom_negatives`: esos contadores miden búsquedas puntuales.
- Si un bloque que necesita el escaneo no pasa la verificación, toda la respuesta es `error corruption`, sin líneas parciales.

## La fusión

Imagina un flujo ordenado por fuente (la memtable y cada tabla, en orden de búsqueda). Toma una y otra vez la clave menor entre las cabezas de los flujos; cuando varios flujos tienen la misma clave, gana el de la fuente más nueva y los demás se descartan. Después emite al ganador si es un valor y está dentro del rango.

```mermaid
---
title: Fusión de tres fuentes
---
flowchart LR
  m["memtable: c=new"] --> merge[tomar la clave menor, gana la fuente más nueva]
  t2["000002: b=mid c=mid e=mid f=mid"] --> merge
  t1["000001: a=old b=old c=old d=old"] --> merge
  merge --> out["a=old b=mid c=new d=old e=mid f=mid"]
```

Un [montículo binario](ref:heap "Cola de prioridad que devuelve primero el elemento menor") ordenado por `(clave, rango de la fuente)` da una fusión `O(N log S)` sobre `N` entradas y `S` fuentes, y permite a los motores reales entregar resultados sin cargar todo. Reunir todas las fuentes en un mapa y después ordenar también cumple el contrato con los tamaños de este proyecto; si lo haces así, aplica las fuentes de la más vieja a la más nueva para que las versiones nuevas sobrescriban a las viejas, y recuerda descartar los tombstones solo **después** de fusionar.

## Cómo implementarlo

- Para leer una tabla en secuencia, recorre su índice: cada entrada indica un bloque que leer y verificar. Si quieres evitar leer bloques anteriores, usa el índice para empezar en el primer bloque que puede contener `inicio`.
- Compara los límites por bytes, como todo lo demás.
- Arma la respuesta completa antes de escribirla, para que un error de corrupción nunca deje medio listado.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
put d 4
EOF
kv data <<'EOF'
delete b
put e 5
put c new
scan
scan b e
scan e b
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- Aparece una clave borrada: filtraste los tombstones en cada fuente en lugar de hacerlo después de elegir la versión más reciente.
- Aparece un valor viejo: cuando hay empate de claves, en tu fusión gana la fuente más antigua.
- Se lista la clave `fin`: el límite superior es exclusivo.
- `Apple` después de `apple`: las comparaciones deben ser por bytes, no sin distinguir mayúsculas.

## Criterios de aceptación

- `scan` sin argumentos lista todas las claves vivas en orden.
- `scan inicio fin` incluye inicio y excluye fin.
- `scan` con una clave lista desde esa clave hasta el final.
- `scan` combina la memtable y todas las tablas en orden de clave.
- `scan` muestra solo la versión más reciente de cada clave.
- Las claves borradas se ocultan, esté el tombstone en la memtable o en una tabla.
- Bases vacías, rangos invertidos o fuera de rango imprimen `end 0`.
- El orden de `scan` es el de bytes sin signo.
- `scan` acepta como máximo dos claves no vacías.
- Un proceso nuevo recorre las mismas claves vivas.
