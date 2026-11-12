## Una clave, muchas versiones

Ya vuelcas la memtable a SSTables verificadas y lees claves desde ellas. En cuanto una clave se vuelve a escribir después de un volcado, sus versiones quedan repartidas: un valor viejo en una tabla, un tombstone en otra más nueva, un valor reciente en la memtable. Esta etapa define qué versión devuelve `get`: **la más reciente**, y un tombstone cuenta como versión.

## El orden de búsqueda

Un motor LSM nunca edita archivos viejos, así que la antigüedad depende de _dónde_ vive cada versión:

1. La **memtable**: las escrituras más nuevas.
2. Las **tablas L0**, del id mayor (el volcado más reciente) al menor.
3. Los niveles más profundos (L1, L2, …), que crean las etapas de compactación. Cada uno de esos niveles tiene como mucho una tabla, y un número de nivel menor siempre es más nuevo.

Busca en las fuentes en ese orden y **detente en la primera que contenga la clave**:

- un valor responde `value <valor>`;
- un tombstone responde `not_found` de inmediato, sin mirar fuentes más antiguas, porque la clave se borró después de que se escribieran esas versiones.

Si ninguna fuente tiene la clave, responde `not_found`. `tables` ya imprime las tablas en este orden.

```mermaid
---
title: Camino de lectura de get
---
flowchart LR
  mem{¿la memtable tiene la clave?} -- valor o tombstone --> answer[responder]
  mem -- no --> t3{¿tabla más nueva?}
  t3 -- valor o tombstone --> answer
  t3 -- no --> t2{¿tabla anterior?}
  t2 -- valor o tombstone --> answer
  t2 -- no --> nf[not_found]
```

## La historia de una clave

Este escenario escribe cuatro versiones de `x`, separadas por volcados (cada sesión tiene exactamente cuatro mutaciones de claves distintas, así que cada una vuelca):

```sh
kv data <<'EOF'
put x 1
put p 1
put q 1
put r 1
EOF
kv data <<'EOF'
delete x
put s 2
put t 2
put u 2
EOF
kv data <<'EOF'
put x 3
put v 3
put w 3
put y 3
EOF
kv data <<'EOF'
get x
delete x
get x
EOF
```

Tras las tres sesiones, `000001.sst` tiene `x = 1`, `000002.sst` tiene un tombstone y `000003.sst` tiene `x = 3`, así que el primer `get x` devuelve `value 3`. El `delete x` guarda un tombstone en la memtable, que ahora oculta todas las tablas: el segundo `get x` responde `not_found`, y también lo hace un proceso nuevo, porque el WAL reproduce el tombstone en la memtable. La salida de la última sesión es:

```text
value 3
ok
not_found
```

## Cómo implementarlo

- Haz que cada fuente devuelva uno de tres resultados: «valor», «tombstone» o «ausente». Solo «ausente» continúa la búsqueda.
- Mantén la lista de tablas en orden de búsqueda (nivel ascendente y luego id descendente) cada vez que agregues una; la compactación agregará tablas en niveles más profundos.
- Dentro de una tabla una clave aparece como mucho una vez, así que una tabla responde en cuanto encuentra la clave.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a old
put b 2
put c 3
put d 4
EOF
kv data <<'EOF'
put a new
get a
EOF
kv data <<'EOF'
tables
get a
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- Reaparecen valores viejos: buscas desde la tabla más antigua, o en la memtable después de las tablas.
- Reaparece una clave borrada: trataste un tombstone como «sigue buscando».
- Los resultados cambian tras reiniciar: no buscas primero en la memtable reproducida o no reproduces los tombstones.
- Orden incorrecto con diez o más tablas: compara los ids como números (los ceros a la izquierda también hacen funcionar la comparación de texto, pero solo con seis dígitos exactos).

## Criterios de aceptación

- Un valor más nuevo en la memtable oculta el de la tabla.
- La tabla más reciente gana sobre las anteriores.
- Un tombstone en la memtable oculta un valor ya volcado.
- Un tombstone en una tabla nueva oculta el valor de una tabla anterior.
- Un valor en una tabla nueva gana sobre un tombstone anterior.
- Un put en la memtable gana sobre un tombstone volcado.
- Una clave que solo existe en la tabla más antigua se encuentra.
- Una clave ausente de todas las fuentes no se encuentra.
- Cada paso del historial de una clave entre tablas y memtable se respeta.
