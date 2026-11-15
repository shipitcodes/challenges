## Saltar las tablas que no necesitas

Gracias al índice disperso ya lees como mucho un bloque por tabla. Un `get` de una clave que no existe todavía lee un bloque de **cada** tabla cuyo rango la cubre, y un motor LSM puede tener muchas tablas. Un [filtro de Bloom](https://dl.acm.org/doi/10.1145/362686.362692 "La prueba de pertenencia de Burton Bloom (1970): ahorra espacio, admite falsos positivos y nunca da falsos negativos") responde, con unos pocos bytes en memoria, una pregunta: «¿esta clave **seguro que no** está en la tabla?». Si la respuesta es sí, la tabla se salta sin tocar el disco. En esta etapa escribes la sección de filtro, la última parte que le falta al formato de tabla, y la consultas antes del índice.

## Cómo funciona el filtro

El filtro es un arreglo de `m` bits, todos en cero al inicio. Para **agregar** una clave, calcula `k = 7` posiciones de bit a partir de su hash y enciende esos bits. Para **probar** una clave, calcula las mismas 7 posiciones:

- si alguna vale 0, la clave nunca se agregó: un **negativo**, garantizado;
- si todas valen 1, la clave _probablemente_ está: lee el bloque para saberlo. Cuando no está, fue un **falso positivo**.

No hay falsos negativos: una clave agregada siempre encuentra encendidos sus 7 bits. Con `n` claves, `m` bits y `k` posiciones, la tasa de falsos positivos es aproximadamente

$$
p \approx \left(1 - e^{-kn/m}\right)^{k}
$$

que, con los 10 bits por clave y 7 posiciones que se usan aquí, ronda el 0.8%.

## El filtro exacto

Todo está fijado para que cada implementación produzca los mismos bytes:

- `n` es la cantidad de entradas de la tabla, **tombstones incluidos**.
- El filtro tiene `ceil(10 × n / 8)` bytes, así que `m = 8 × bytes` bits. Con 4 entradas: 5 bytes, 40 bits.
- El hash es [FNV-1a](https://www.rfc-editor.org/rfc/rfc9923 "Hash de Fowler/Noll/Vo: aplica XOR de cada byte al estado y luego multiplica por el primo FNV") de 64 bits sobre los bytes de la clave: empieza con `h = 0xcbf29ce484222325`; por cada byte, `h = h XOR byte` y luego `h = h × 0x100000001b3` módulo 2⁶⁴. Valor de comprobación: FNV-1a 64 de `a` es `0xaf63dc4c8601ec8c`.
- Divídelo: `h1 = h mod 2³²` (los 32 bits bajos) y `h2 = h >> 32` (los 32 bits altos).
- Las 7 posiciones son `p_i = (h1 + i × h2) mod m` para `i = 0 … 6`, calculadas con enteros de 64 bits sin signo (no puede haber desbordamiento: ambas mitades son menores que 2³²).
- El bit `p` es el bit `p mod 8` (valor `1 << (p mod 8)`) del byte `p / 8`.

La multiplicación debe [dar la vuelta](ref:wrapping-mul "Multiplica módulo 2⁶⁴ en lugar de fallar por desbordamiento"): el `*` sin signo de Go ya lo hace (y su biblioteca estándar ofrece `fnv.New64a`); en Rust usa `wrapping_mul`, porque un `*` normal entra en pánico por desbordamiento en compilaciones de depuración.

La sección de filtro son los bytes del filtro seguidos de su CRC-32. El offset del filtro en el footer apunta al primer byte del filtro, y la sección termina donde empieza el footer. Al arrancar, lee el filtro de cada tabla y revisa su CRC-32; una diferencia es fatal (`error: corrupt table <nombre de archivo>`, código 1).

### Una tabla completa

Para `put ant 1`, `put bee 22`, `delete cat`, `put dog 4444` la tabla tiene 111 bytes:

```text
0   37 00 00 00                     bloque de datos: contenido de 55 bytes
4   01 03 00 00 00 01 00 00 00 61 6e 74 31               ant = 1
17  01 03 00 00 00 02 00 00 00 62 65 65 32 32            bee = 22
31  02 03 00 00 00 00 00 00 00 63 61 74                  cat, tombstone
43  01 03 00 00 00 04 00 00 00 64 6f 67 34 34 34 34      dog = 4444
59  45 90 77 e4                     crc32 del contenido
63  03 00 00 00 61 6e 74 00 00 00 00 3f 00 00 00         índice: "ant", offset 0, tamaño 63
78  8b 6e dd 9d                     crc32 de la entrada de índice
82  a9 12 6d 8e 16                  filtro: 40 bits
87  09 cd de 50                     crc32 del filtro
91  3f 00 00 00 52 00 00 00 04 00 00 00 00 00 00 00 4c 53 4d 31
                                    footer: índice 63, filtro 82, 4 entradas, nivel 0, LSM1
```

Las posiciones de cada clave, con `m = 40`:

```text
ant  fnv 0xe6f7a71905200db6  bits 22 31 0 9 18 27 36
bee  fnv 0x002b0f19132cc9df  bits 7 0 33 26 19 12 5
cat  fnv 0xf5e307190ce4a327  bits 7 16 25 34 3 12 21
dog  fnv 0xcaaf3b18f47478e9  bits 33 33 33 33 33 33 33
```

`dog` muestra una debilidad conocida del doble hashing simple: su `h2` es múltiplo de 40, así que las siete posiciones caen en el mismo bit. Los filtros de producción alteran el paso para evitarlo; aquí la fórmula se mantiene simple para que los bytes sean reproducibles.

## El camino de lectura con el filtro

Para cada tabla en orden de búsqueda:

1. Prueba la clave contra el filtro. Si es un negativo, incrementa el contador de la sesión `bloom_negatives` y pasa a la siguiente fuente.
2. Si no, continúa exactamente como antes: índice, como mucho un bloque, `blocks_read`.

```mermaid
---
title: get a través de una tabla
---
flowchart LR
  bloom{¿el filtro dice tal vez?} -- no --> next[siguiente tabla, bloom_negatives + 1]
  bloom -- sí --> index{¿el índice tiene un bloque?}
  index -- no --> next2[siguiente tabla]
  index -- sí --> block[leer un bloque, blocks_read + 1]
```

`stat bloom_negatives` imprime el contador; igual que `blocks_read`, empieza en 0 en cada sesión y solo `get` lo modifica.

**Los tombstones entran al filtro.** Si una tabla más nueva guarda un tombstone de `x` pero su filtro no incluyó `x`, una búsqueda saltaría esa tabla y encontraría el valor viejo: una clave borrada volvería a la vida.

## Cómo implementarlo

- Construye el filtro con las mismas entradas ordenadas que usas para los bloques, durante el volcado (y después, en la compactación).
- Conserva en memoria los bytes del filtro de cada tabla junto a su índice.
- Antes de depurar tablas completas, escribe una pequeña comprobación de FNV-1a con el valor de `a` de arriba.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put ant 1
put bee 22
delete cat
put dog 4444
EOF
od -A d -t x1 data/000001.sst
kv data <<'EOF'
get bat
get ant
stat blocks_read
stat bloom_negatives
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `000001.sst different` solo en los bytes del filtro: revisa el tamaño en bytes (`ceil(10n/8)`), el orden de los bits dentro de un byte (el bit 0 es el menos significativo) y que `h1` sea la mitad baja.
- Valores FNV incorrectos: usaste FNV-1 (multiplicar y luego XOR) en lugar de FNV-1a (XOR y luego multiplicar), u otra base inicial.
- Reaparece una clave borrada: faltan en el filtro las claves con tombstone.
- `bloom_negatives` sale demasiado alto: una tabla que el filtro rechaza cuenta una vez, no una vez por bit.

## Criterios de aceptación

- La tabla completa coincide: datos, índice, filtro de Bloom y footer.
- Una clave ausente que el filtro rechaza no lee bloques.
- Un falso positivo cuesta una lectura de bloque y responde `not_found`.
- Una clave presente siempre pasa el filtro.
- Las claves con tombstone entran al filtro para que los borrados se encuentren.
- Cada tabla que rechaza la clave cuenta un negativo del filtro.
- Un bloque de filtro dañado detiene el arranque.
- `bloom_negatives` empieza en 0 en cada sesión.
