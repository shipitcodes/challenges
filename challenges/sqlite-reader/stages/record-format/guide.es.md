## Decodificar registros

Con `.cells` ya lees la cabecera de cada registro: su tamaño y sus tipos seriales. Ahora agregas `.records N`, que decodifica los **valores** y los imprime como lo hace el [modo lista](https://www.sqlite.org/cli.html#output_formats "Modo de salida predeterminado de sqlite3: valores separados por |") de `sqlite3`. A partir de aquí ya puedes ver los datos de verdad de una página.

### Modelo mental: tipos seriales

Después de la cabecera vienen los valores, uno por tipo serial y en el mismo orden. El [tipo serial](https://www.sqlite.org/fileformat2.html#record_format "Tabla oficial de tipos seriales y sus tamaños") dice qué es cada valor y cuántos bytes ocupa:

| Tipo serial      | Bytes            | Valor                                                    |
| ---------------- | ---------------- | -------------------------------------------------------- |
| 0                | 0                | NULL                                                     |
| 1, 2, 3, 4, 5, 6 | 1, 2, 3, 4, 6, 8 | entero big-endian con signo (complemento a dos)          |
| 7                | 8                | número de punto flotante IEEE 754 de 64 bits, big-endian |
| 8, 9             | 0                | los enteros constantes 0 y 1                             |
| 10, 11           | —                | reservados (no aparecen en archivos válidos)             |
| N ≥ 12 par       | (N − 12) / 2     | BLOB de esa longitud                                     |
| N ≥ 13 impar     | (N − 13) / 2     | texto de esa longitud **en bytes** (UTF-8)               |

Los enteros de 3 y 6 bytes son los que más fallan: hay que **extender el signo**. Si el bit alto del primer byte vale 1, el número es negativo.

### Cómo se imprime cada valor

Los valores de un registro se unen con `|`, sin espacios ni escapes (un texto que contiene `|` se imprime tal cual):

| Valor  | Se imprime como                                                       | Ejemplo                     |
| ------ | --------------------------------------------------------------------- | --------------------------- |
| NULL   | cadena vacía                                                          | (nada)                      |
| entero | decimal, con `-` si es negativo                                       | `-70000`                    |
| real   | 15 dígitos significativos, sin ceros finales; si no queda punto, `.0` | `0.333333333333333`, `12.0` |
| texto  | los bytes UTF-8 tal cual                                              | `café ñandú`                |
| BLOB   | `X'` + hexadecimal en mayúsculas + `'`                                | `X'00FF10'`, `X''`          |

La regla de los reales es la de `printf("%.15g")` de C, que también usa SQLite: redondea a 15 dígitos significativos y quita los ceros finales de la parte decimal (y el punto, si queda solo). Después, si el resultado no tiene punto, agrega `.0`. Las pruebas solo usan reales con magnitud entre 0.0001 y 10¹⁵, así que nunca aparece notación exponencial. Cada lenguaje tiene una forma de [formatear con 15 dígitos](ref:format-float "Formatear un double con 15 dígitos significativos"); en Java, `BigDecimal` con `MathContext(15, RoundingMode.HALF_EVEN)`, `stripTrailingZeros()` y `toPlainString()` da el mismo resultado.

Los BLOB son la única diferencia con `sqlite3`, que los imprime en crudo: aquí se escriben como literal SQL para que la salida siempre sea texto legible.

### El contrato de `.records N`

Una línea por celda, en el orden del arreglo de punteros, con los valores del registro unidos por `|`.

- **Hoja de tabla:** el registro de cada fila. El rowid **no** forma parte del registro, así que no aparece (ya lo muestra `.cells`).
- **Hoja o interior de índice:** el registro de cada entrada: las columnas indexadas y, al final, el rowid de la fila.
- **Interior de tabla:** sus celdas no tienen registro → `error: page <N> has no records`.

Una columna `INTEGER PRIMARY KEY` es un [alias del rowid](https://www.sqlite.org/lang_createtable.html#rowid "La columna INTEGER PRIMARY KEY guarda el rowid y el registro guarda NULL"): el registro guarda NULL en su lugar. Por eso la primera columna de `notes` sale vacía:

```sh
mysqlite notes.db '.records 2'
```

```text
|shopping|milk, eggs
|ideas|
|todo|call Ana
```

La tabla `ints` de `types.db` tiene un entero de cada tamaño, y `reals` varios dobles:

```text
null|
zero|0
one|1
int8|-100
int16|1000
int24|-70000
int32|2147483647
int48|-140737488355328
int64|9007199254740993
```

```text
half|2.5
third|0.333333333333333
whole|12.0
negative|-0.125
tiny|0.001
large|123456789.75
```

Un registro puede tener **menos valores** que columnas la tabla: las filas escritas antes de un [`ALTER TABLE ADD COLUMN`](https://www.sqlite.org/lang_altertable.html#altertabaddcol "Agregar una columna no reescribe las filas existentes") no se reescriben. `.records` imprime solo los valores guardados.

En esta etapa todos los registros caben en su página. Los que continúan en páginas de desbordamiento llegan en la etapa «B-trees de varias páginas».

### Cómo implementarlo

1. A partir de la cabecera (`.cells` ya la lee), recorre los tipos seriales y avanza una posición por valor con el tamaño de la tabla.
2. Para enteros, lee `n` bytes big-endian y extiende el signo: si el primer byte es ≥ 0x80, resta 2^(8·n).
3. Para reales, interpreta 8 bytes big-endian como IEEE 754 ([decodificar un double](ref:decode-float "Convertir 8 bytes en un double")).
4. Para texto, decodifica los bytes como UTF-8; para BLOB, conviértelos a hexadecimal en mayúsculas ([hexadecimal](ref:hex "Convertir bytes a texto hexadecimal")).
5. Representa los valores con un tipo propio (NULL, entero, real, texto, BLOB): `SELECT` y `WHERE` los reutilizarán.

### Cómo probar localmente

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(v); INSERT INTO t VALUES (NULL), (-70000), (2.5), ('ñ'), (x'00ff');"
./.shipcode/mysqlite demo.db '.records 2'
sqlite3 demo.db "SELECT v FROM t"       # compara con sqlite3 (salvo el BLOB)
sh harness/run.sh < escenario.sh
```

### Depuración

- `int24` sale `16707216`: falta extender el signo de los enteros de 3 bytes (lo mismo para 6 bytes).
- `third` sale `0.3333333333333333`: usaste la representación más corta del lenguaje en lugar de 15 dígitos.
- `whole` sale `12`: a un real sin parte decimal le falta `.0`.
- Texto cortado o con bytes de más: la longitud del tipo serial está en **bytes**, no en caracteres.
- BLOB `x'00ff10'`: el hexadecimal va en mayúsculas.
- Una columna corrida a partir de cierto valor: un tipo 8 o 9 no ocupa bytes; no avances la posición.

### Criterios de aceptación

- ✅ Muestra un NULL vacío donde el registro guarda la columna INTEGER PRIMARY KEY.
- ✅ Decodifica enteros con signo de 1, 2, 3, 4, 6 y 8 bytes, y las constantes 0 y 1.
- ✅ Decodifica doubles IEEE 754 y los imprime con 15 dígitos significativos.
- ✅ Decodifica texto UTF-8 cuyo largo se mide en bytes.
- ✅ Imprime BLOB como `X'...'` en hexadecimal mayúsculo.
- ✅ Decodifica las filas del esquema, incluida una con `sql` NULL.
- ✅ Decodifica registros de índice: clave y rowid al final.
- ✅ Decodifica la clave que guarda una celda interior de índice.
- ✅ Muestra solo los valores guardados en registros anteriores a ADD COLUMN.
- ✅ Rechaza `.records` sobre una página interior de tabla.
