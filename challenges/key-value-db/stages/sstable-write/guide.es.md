## De la memtable a la SSTable

Ya mantienes una memtable ordenada con tombstones, protegida por el WAL. Una memtable no puede crecer para siempre, y reproducir un log cada vez más largo vuelve más lento cada arranque. Por eso, cuando la memtable se llena, el motor la **vuelca**: escribe sus entradas, en orden, en una **SSTable** inmutable (_sorted string table_) y vuelve a empezar con una memtable y un WAL vacíos. Los datos viven ahora en la tabla, y `get` tiene que seguir encontrándolos ahí.

## Cuándo y cómo volcar

Después de aplicar un `put` o un `delete` a la memtable, si la memtable tiene **4 entradas** (claves distintas, tombstones incluidos), vuélcala antes de responder `ok`:

1. Escribe la tabla en un archivo temporal dentro del directorio de datos, [sincronízalo](ref:fsync "Envía el contenido del archivo al dispositivo de almacenamiento") y [renómbralo](ref:rename "Reemplaza o crea una ruta con otro archivo de forma atómica") a su nombre final. Ningún lector ve una tabla a medio escribir con un nombre válido.
2. Recorta `wal.log` a 0 bytes: sus registros ya están en la tabla.
3. Vacía la memtable.

Si el proceso muere entre los pasos 1 y 2, el WAL todavía tiene registros que también están en la tabla. Reproducirlos no hace daño: la memtable recibe los mismos valores que tiene la tabla.

Sobrescribir no llena la memtable: `put a 1`, `put a 2`, `put b 1`, `put b 2`, `put c 1` dejan tres entradas y ninguna tabla.

### Nombres de las tablas

Las tablas se nombran con un id decimal de 6 dígitos con ceros a la izquierda: `000001.sst`, `000002.sst`… Al arrancar, el siguiente id es 1 más el id mayor entre los archivos del directorio llamados exactamente `NNNNNN.sst` (1 si no hay ninguno); cada tabla nueva toma el siguiente id. Después de cada comando el directorio contiene solo `wal.log` y las tablas vivas: no puede quedar ningún archivo temporal, porque las pruebas listan el directorio con `ls`.

## El formato de la tabla

Todos los enteros son de 32 bits sin signo en little-endian. Una tabla es una secuencia de secciones:

```text
bloque de datos 0 … bloque n-1   esta etapa
sección de índice                etapa sparse-index (vacía por ahora)
sección de filtro                etapa bloom-filter (vacía por ahora)
footer, 20 bytes                 esta etapa
```

Las **entradas** usan el formato de registro del WAL sin el checksum: `tipo` (1 valor, 2 tombstone), longitud de clave `K`, longitud de valor `V` (0 en un tombstone), clave y valor; es decir, `9 + K + V` bytes.

**Bloques de datos.** Toma las entradas en orden de clave y agrégalas al _contenido_ (payload) del bloque actual. Después de agregar una entrada, si el contenido tiene **64 bytes o más**, cierra el bloque; el último bloque se cierra con lo que quede. Un bloque cerrado se escribe así:

```text
longitud del contenido P (4 bytes) | contenido (P bytes) | crc32 del contenido (4 bytes)
```

Para `put d 4`, `put b 2`, `delete c`, `put a 1` las cuatro entradas ocupan 43 bytes, así que hay un bloque de 51 bytes:

```text
2b 00 00 00                                  P = 43
01 01 00 00 00 01 00 00 00 61 31             a = 1
01 01 00 00 00 01 00 00 00 62 32             b = 2
02 01 00 00 00 00 00 00 00 63                c, tombstone
01 01 00 00 00 01 00 00 00 64 34             d = 4
a9 2a a9 82                                  crc32 de los 43 bytes del contenido
```

La regla de 64 bytes se revisa **después** de cada entrada, así que una entrada grande puede cerrar un bloque por sí sola. Con valores de 54, 53, 1 y 1 bytes para `a`, `b`, `c` y `d`, las entradas ocupan 64, 63, 11 y 11 bytes y los bloques son `[a]`, `[b, c]` y `[d]`.

**Footer.** Los últimos 20 bytes de cada tabla:

```text
offset del índice (4) | offset del filtro (4) | cantidad de entradas (4) | nivel (4) | "LSM1"
```

Por ahora ambos offsets son iguales a la longitud de los bloques de datos (las secciones de índice y filtro están vacías), el nivel es 0 en toda tabla volcada y el número mágico son los cuatro bytes ASCII `LSM1`. Las etapas sparse-index y bloom-filter llenan las dos secciones vacías; los bloques de datos nunca se mueven.

## Leer las claves volcadas

Ahora `get` busca primero en la memtable y después en las tablas. Para buscar en una tabla, recorre sus bloques de datos desde el offset 0 hasta el offset del índice (cada bloque empieza con la longitud de su contenido) y decodifica las entradas. Las entradas están ordenadas, así que puedes detenerte en la primera clave mayor que la buscada. Un tombstone significa `not_found`.

En esta etapa las pruebas nunca guardan dos versiones de la misma clave en lugares distintos (memtable y tabla, o dos tablas); elegir la versión correcta es el tema de la etapa merged-reads.

## El comando `tables`

`tables` (sin argumentos) lista las tablas vivas en **orden de búsqueda** (por ahora, el id más nuevo primero) y luego `end <cantidad>`:

```text
L<nivel> <nombre de archivo> <cantidad de entradas>
end <cantidad>
```

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
tables
put d 4
tables
memtable
EOF
ls data
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
```

```text
ok
ok
ok
end 0
ok
L0 000001.sst 4
end 1
end 0
000001.sst
wal.log
wal.log=0
```

Al arrancar, localiza las tablas y lee sus footers (de ahí salen el nivel y la cantidad de entradas). Validar tablas dañadas es la siguiente etapa.

```mermaid
---
title: Volcado
---
flowchart LR
  mem[la memtable llega a 4 entradas] --> tmp[escribir bloques ordenados y footer en un archivo temporal]
  tmp --> sync[sincronizar y renombrar a NNNNNN.sst]
  sync --> wal[recortar wal.log]
  wal --> clear[vaciar la memtable]
```

## Cómo implementarlo

- Escribe una función que convierta entradas ordenadas en los bytes de una tabla; el volcado y la compactación posterior la usan. Separa la construcción de bloques de la escritura del archivo.
- Conserva en memoria la lista de tablas abiertas con su id, nivel, cantidad de entradas y contenido (con estos tamaños basta con leer archivos completos).
- Asegúrate de que `tables` y `ls` coincidan: el archivo temporal se renombra, nunca se queda.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put d 4
put b 2
delete c
put a 1
tables
EOF
od -A d -t x1 data/000001.sst
kv data <<'EOF'
get a
get c
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `data blocks different`: revisa el orden de las entradas, la longitud del contenido (no incluye sus propios 4 bytes ni el checksum) y la codificación del tombstone (`V = 0`, sin bytes de valor).
- Los bloques se dividen en el lugar equivocado: la condición es «longitud del contenido ≥ 64» después de agregar, no «superaría 64».
- `000001.sst` vuelve a aparecer tras reiniciar: el contador de ids debe empezar en el id mayor existente más uno.
- El WAL conserva registros tras un volcado, o reaparecen claves en la memtable al reiniciar: olvidaste recortar el WAL.

## Criterios de aceptación

- La cuarta entrada de la memtable la vuelca a `000001.sst` y vacía el WAL.
- Sobrescribir claves no hace crecer la memtable.
- Un tombstone ocupa un lugar en la memtable y se vuelca.
- Un volcado escribe las entradas ordenadas en un bloque con checksum.
- Un bloque se cierra cuando su contenido llega a 64 bytes.
- Las claves volcadas se siguen encontrando con `get` en la misma sesión.
- Un proceso nuevo lee de la tabla las claves volcadas.
- Cada volcado crea una nueva tabla L0 y se listan de la más reciente a la más antigua.
- Los ids de tabla continúan después de reiniciar.
- Las escrituras posteriores a un volcado van a una memtable y un WAL nuevos.
- Las entradas reproducidas desde el WAL cuentan para el volcado.
