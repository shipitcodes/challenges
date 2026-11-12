## Varints y celdas

Ya decodificas la cabecera de cualquier página y su arreglo de punteros. Cada puntero lleva a una **celda**: el dato que guarda la página. Ahora agregas `.cells N`, que decodifica la estructura de cada celda. Casi todo en una celda es un **varint**, el entero de longitud variable de SQLite, así que esta etapa trata sobre leerlos bien.

### Modelo mental: el varint de SQLite

Un [varint](https://www.sqlite.org/fileformat2.html#varint "Entero de 1 a 9 bytes, big-endian, con bit de continuación") ocupa de 1 a 9 bytes y es big-endian:

- En los bytes 1 a 8 se usan los 7 bits bajos; el bit alto (`0x80`) indica que sigue otro byte.
- Si se llega al **noveno** byte, se usan sus **8 bits completos** y ahí termina.
- El resultado es un entero de 64 bits. Los rowid son enteros **con signo** de 64 bits (complemento a dos): un rowid negativo siempre ocupa 9 bytes.

Ejemplos reales de `types.db`:

| Bytes                        | Cálculo                       | Valor                      |
| ---------------------------- | ----------------------------- | -------------------------- |
| `09`                         | 9                             | 9                          |
| `82 2C`                      | (0x02 << 7) + 0x2C            | 300                        |
| `81 37`                      | (0x01 << 7) + 0x37            | 183                        |
| `FF FF FF FF FF FF FF FF FF` | 8 × 7 bits en 1 + 8 bits en 1 | 2⁶⁴ − 1 → **−1** con signo |
| `C0 80 80 80 80 80 80 80 00` | 0x40 seguido de ceros         | **−9223372036854775808**   |

### Modelo mental: los cuatro formatos de celda

El [formato de la celda](https://www.sqlite.org/fileformat2.html#b_tree_pages "Tabla oficial de los campos de cada tipo de celda") depende del tipo de página:

| Página                 | Contenido de la celda, en orden                                      |
| ---------------------- | -------------------------------------------------------------------- |
| hoja de tabla (13)     | varint tamaño del payload · varint rowid · payload                   |
| interior de tabla (5)  | 4 bytes: página hija izquierda · varint rowid (la clave)             |
| hoja de índice (10)    | varint tamaño del payload · payload                                  |
| interior de índice (2) | 4 bytes: página hija izquierda · varint tamaño del payload · payload |

El **payload** es un [registro](https://www.sqlite.org/fileformat2.html#record_format "Cabecera de tipos seriales seguida de los valores"). Empieza con su cabecera: un varint con el **tamaño de la cabecera** (contándose a sí mismo) y después un varint por columna, el **tipo serial**. En esta etapa solo lees esa cabecera; los valores llegan en la siguiente.

En la página interior de una tabla, la celda `i` dice: «las filas con rowid ≤ clave están en la página hija». Las filas mayores que la última clave están bajo el puntero derecho que ya imprimes con `.page`.

### El contrato de `.cells N`

Una línea por celda, en el orden del arreglo de punteros, numeradas desde 0. Los campos van separados por un espacio, con formato `nombre=valor`:

| Página             | Línea                                                            |
| ------------------ | ---------------------------------------------------------------- |
| hoja de tabla      | `cell <i>: rowid=<r> payload=<P> header=<H> types=<t1>,<t2>,...` |
| interior de tabla  | `cell <i>: child=<página> rowid=<r>`                             |
| hoja de índice     | `cell <i>: payload=<P> header=<H> types=<t1>,<t2>,...`           |
| interior de índice | `cell <i>: child=<página> payload=<P> header=<H> types=<t1>,...` |

`payload` es el tamaño **total** del payload que indica el varint, `header` es el tamaño de la cabecera del registro y `types` son los tipos seriales separados por comas, sin espacios. Una página sin celdas no imprime nada. Ejemplos:

```sh
mysqlite notes.db '.cells 2'
```

```text
cell 0: rowid=1 payload=22 header=4 types=0,29,33
cell 1: rowid=2 payload=9 header=4 types=0,23,0
cell 2: rowid=3 payload=16 header=4 types=0,21,29
```

```sh
mysqlite deep.db '.cells 2'       # raíz interior de un árbol de tres niveles
```

```text
cell 0: child=38 rowid=1152921504606864976
```

```sh
mysqlite garden.db '.cells 4'     # hoja del índice idx_plants_bed
```

```text
cell 0: payload=3 header=3 types=9,9
cell 1: payload=4 header=3 types=9,1
cell 2: payload=5 header=3 types=1,1
cell 3: payload=5 header=3 types=1,1
```

Los errores son los de `.page`: `error: invalid page number` y `error: page <N> is not a b-tree page`.

### Cómo implementarlo

1. Escribe `varint(bytes, pos)` que devuelva el valor y la posición siguiente. Acumula con desplazamientos de 7 bits y trata el noveno byte aparte.
2. Convierte el resultado a entero con signo de 64 bits para los rowid ([enteros de 64 bits](ref:int64 "Cómo representar un entero sin signo de 64 bits como entero con signo en tu lenguaje")). En Go, `int64(u)`; en Java, un `long` ya es complemento a dos; en Python, resta 2⁶⁴ si el valor es ≥ 2⁶³.
3. Para cada puntero, recorre los campos según el tipo de página. La página hija izquierda es un entero de 4 bytes big-endian, no un varint.
4. Lee la cabecera del registro: el primer varint es su tamaño `H`; sigue leyendo tipos hasta haber consumido `H` bytes desde el inicio del payload.

```text
valor = 0
para k en 0..7:
    b = bytes[pos + k]
    valor = (valor << 7) | (b & 0x7F)
    si b < 0x80: devolver valor, pos + k + 1
valor = (valor << 8) | bytes[pos + 8]
```

### Cómo probar localmente

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(id INTEGER PRIMARY KEY, x); INSERT INTO t VALUES (300, 'a'), (-1, NULL);"
./.shipcode/mysqlite demo.db '.cells 2'
sh harness/run.sh < escenario.sh
```

### Depuración

- Rowids enormes donde esperabas `-1`: falta la conversión a entero con signo.
- El rowid de 9 bytes sale mal: tratas el noveno byte como los demás (solo 7 bits).
- En Java, valores negativos en varints cortos: convierte cada byte con `& 0xFF` antes de usarlo.
- `types=` con un tipo de más o de menos: el tamaño de la cabecera incluye su propio varint.
- En las páginas interiores, `child` absurdo: son 4 bytes fijos antes del varint, no un varint.

### Criterios de aceptación

- ✅ Decodifica rowid, payload y tipos de una hoja de tabla.
- ✅ Decodifica rowids de 1 a 9 bytes, incluidos negativos.
- ✅ Decodifica un tamaño de payload y un tipo serial de dos bytes.
- ✅ Decodifica las celdas del esquema en la página 1.
- ✅ Decodifica hijos izquierdos y claves rowid de 9 bytes en una página interior.
- ✅ Decodifica celdas de hoja de índice, que no tienen varint de rowid.
- ✅ Decodifica celdas interiores de índice: hijo y payload de clave.
- ✅ No imprime nada para una página sin celdas.
- ✅ Rechaza `.cells` sobre una página de la lista libre.
