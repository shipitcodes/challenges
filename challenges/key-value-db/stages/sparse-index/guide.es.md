## Deja de recorrer la tabla

Ya lees la versión correcta de una clave entre la memtable y todas las tablas. Pero para encontrar una clave dentro de una tabla recorres sus bloques desde el principio: buscar en el último bloque de una tabla grande lee la tabla completa. Un **índice disperso** lo resuelve: una entrada por bloque, con la primera clave y la posición del bloque. Es tan pequeño que cabe en memoria, y una búsqueda binaria sobre él te dice cuál es el **único bloque** que puede contener una clave. A partir de esta etapa, buscar en una tabla lee como mucho un bloque, y un contador nuevo lo demuestra.

## La sección de índice

Justo después de los bloques de datos, escribe una entrada de índice por bloque de datos, en orden, seguida de la CRC-32 de todas las entradas:

```text
longitud de la primera clave K (4) | primera clave (K bytes) | offset del bloque (4) | tamaño del bloque (4)
… una entrada por bloque …
crc32 de todas las entradas del índice (4)
```

El offset del bloque es donde empieza su campo de longitud; el tamaño es el bloque completo, `8 + P`. El offset del índice en el footer sigue siendo la longitud de los bloques de datos; el offset del filtro ahora apunta justo después de la sección de índice (la sección de filtro sigue vacía).

Para la tabla con valores de 54, 53, 1 y 1 bytes de la etapa de volcado, los bloques son `[a]` en 0 (72 bytes), `[b, c]` en 72 (82 bytes) y `[d]` en 154 (19 bytes). Su sección de índice ocupa 43 bytes:

```text
01 00 00 00 61 00 00 00 00 48 00 00 00   "a", offset 0,   tamaño 72
01 00 00 00 62 48 00 00 00 52 00 00 00   "b", offset 72,  tamaño 82
01 00 00 00 64 9a 00 00 00 13 00 00 00   "d", offset 154, tamaño 19
4d 30 6f be                              crc32 de los 39 bytes anteriores
```

y el footer indica offset de índice 173 y offset de filtro 216. Es _disperso_ porque solo se indexa la primera clave de cada bloque, no todas las claves.

Al arrancar, lee en memoria la sección de índice de cada tabla y revisa su CRC-32. Una diferencia (o una entrada que no cabe) es tan fatal como un footer malo: `error: corrupt table <nombre de archivo>` en stderr y código de salida 1.

## Búsquedas con el índice

Para buscar una clave en una tabla:

1. Haz una búsqueda binaria en el índice del **último bloque cuya primera clave sea ≤ la clave**.
2. Si no hay ninguno (la clave es menor que la primera clave de la tabla), la clave no está en esta tabla: pasa a la siguiente fuente **sin leer nada**.
3. Si lo hay, lee y verifica exactamente ese bloque y busca la clave en él. Si no está ahí, no está en la tabla.

```mermaid
---
title: Índice disperso sobre cuatro bloques
---
flowchart LR
  idx[índice en memoria: a, b, c, d] -->|"get c: última primera clave ≤ c"| b3[leer solo el bloque que empieza en c]
  idx -->|"get 0: menor que a"| skip[saltar la tabla]
```

Como solo se lee el bloque necesario, un daño en otro bloque ya no afecta esa búsqueda.

## El comando `stat` y `blocks_read`

`stat <nombre>` imprime un contador de la sesión actual como `<nombre> <valor>`. El primer contador es `blocks_read`: la cantidad de bloques de datos que los comandos `get` han leído de las tablas en esta sesión. Cada sesión empieza en 0; los escaneos (una etapa posterior) no cuentan. Un nombre faltante, un nombre desconocido o argumentos de más responden `error bad arguments`.

Con cuatro entradas cuyos valores tienen 55 bytes, cada entrada (65 bytes) cierra su propio bloque, así que la tabla tiene cuatro bloques:

```sh
kv data <<'EOF'
put a AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
put b BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB
put c CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC
put d DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD
EOF
kv data <<'EOF'
get d
stat blocks_read
get 0
stat blocks_read
EOF
```

La segunda sesión imprime `value DDD…` (55 `D`), `blocks_read 1`, `not_found` y `blocks_read 1`: `0` va antes que `a`, así que no se lee ningún bloque. Una búsqueda que responde la memtable tampoco lee bloques, y una clave encontrada en la tabla más nueva nunca toca las anteriores.

## Cómo implementarlo

- Conserva por tabla un vector de `(primera clave, offset, tamaño)` cargado al arrancar. Una [búsqueda binaria](ref:binary-search "Encuentra la primera posición donde un predicado se cumple") sobre él es una sola llamada: `sort.Search` en Go, `partition_point` en Rust.
- Construye el índice mientras construyes los bloques: al cerrar cada bloque ya conoces su primera clave, su offset y su tamaño.
- Haz que el contador sea parte del motor y se incremente exactamente donde se lee un bloque de datos.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
put b BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB
put c CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC
put d DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD
EOF
printf '#' | dd of=data/000001.sst bs=1 seek=20 conv=notrunc 2>/dev/null
kv data <<'EOF'
get d
get a
stat blocks_read
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `blocks_read 4` para la última clave: sigues recorriendo los bloques desde el principio.
- La búsqueda no encuentra una clave que es la primera de un bloque: tu búsqueda encuentra el último bloque cuya primera clave es `<` en lugar de `≤`.
- `data and index different`: revisa el campo de tamaño (bloque completo, `8 + P`) y que la CRC cubra todas las entradas del índice pero no a sí misma.
- Los contadores sobreviven a un reinicio: son por sesión y deben empezar en 0.

## Criterios de aceptación

- El bloque índice lista primera clave, offset y tamaño de cada bloque de datos.
- Una búsqueda en el último bloque lee exactamente un bloque.
- Cada búsqueda en tabla suma un bloque al contador de la sesión.
- Una clave menor que la primera del índice no lee ningún bloque.
- Una clave que responde la memtable no lee bloques.
- Una clave encontrada en la tabla más nueva no toca las anteriores.
- Una tabla nueva con claves todas mayores se salta sin leer.
- Un daño en un bloque que el índice salta no afecta la búsqueda.
- `blocks_read` empieza en 0 en cada sesión.
- `stat` recibe exactamente un nombre de contador conocido.
- Un bloque índice dañado detiene el arranque.
