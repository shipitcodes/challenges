## Localizar y decodificar una página

Ya validas la cabecera y conoces el tamaño de página, los bytes reservados y el número de páginas. Ahora agregas `.page N`: encontrar la página N dentro del archivo y decodificar su **cabecera de B-tree** y su **arreglo de punteros a celdas**. Es la base de todo lo demás: tablas, índices y el propio esquema viven en páginas de B-tree.

### Modelo mental: páginas numeradas desde 1

Las páginas se numeran desde **1**. La página N empieza en el byte `(N - 1) × tamaño de página`. La página 1 es especial: empieza en el byte 0, pero sus primeros 100 bytes son la cabecera del archivo, así que su cabecera de B-tree está en el **byte 100**.

Casi todas las páginas pertenecen a un [B-tree](https://www.sqlite.org/fileformat2.html#b_tree_pages "Estructura de las páginas de B-tree: cabecera, punteros y celdas"). Su primer byte indica el tipo:

| Byte | Tipo               | Nombre en `.page` |
| ---: | ------------------ | ----------------- |
|    2 | interior de índice | `index interior`  |
|    5 | interior de tabla  | `table interior`  |
|   10 | hoja de índice     | `index leaf`      |
|   13 | hoja de tabla      | `table leaf`      |

Las hojas guardan los datos; las páginas interiores guardan punteros a páginas hijas. Otras páginas (las de la [lista libre](https://www.sqlite.org/fileformat2.html#the_freelist "Páginas sin uso que SQLite guarda para reutilizar") o las de desbordamiento) **no** tienen cabecera de B-tree.

La cabecera de B-tree mide 8 bytes en las hojas y 12 en las interiores. Todos los enteros son big-endian sin signo:

| Offset | Bytes | Campo                                                     | Línea de `.page`        |
| -----: | ----: | --------------------------------------------------------- | ----------------------- |
|      0 |     1 | tipo de página                                            | `type`                  |
|      1 |     2 | offset del primer bloque libre, 0 si no hay               | `first freeblock`       |
|      3 |     2 | número de celdas                                          | `cell count`            |
|      5 |     2 | inicio del área de contenido; **0 significa 65536**       | `cell content area`     |
|      7 |     1 | bytes libres fragmentados                                 | `fragmented free bytes` |
|      8 |     4 | puntero a la página hija más a la derecha (solo interior) | `right-most pointer`    |

Justo después de la cabecera está el **arreglo de punteros a celdas**: un entero de 2 bytes por celda, en orden de clave (no en orden físico). Cada puntero es un offset **desde el inicio de la página**, también en la página 1.

![Estructura de una página de B-tree](assets/btree-page-layout-es.svg "Regiones de una página: cabecera, punteros, espacio libre, celdas y bytes reservados")

### El contrato de `.page N`

`.page N` imprime estas líneas, en este orden, con el formato `nombre: valor`:

```text
page: <N>
offset: <(N - 1) × tamaño de página>
type: <table leaf | table interior | index leaf | index interior>
first freeblock: <número>
cell count: <número>
cell content area: <número; 65536 si el campo vale 0>
fragmented free bytes: <número>
right-most pointer: <número>          ← solo en páginas interiores
cell pointers: <p0> <p1> ...
```

En `cell pointers:` cada puntero va precedido de un espacio, en el orden del arreglo. Si la página no tiene celdas, la línea es exactamente `cell pointers:`. Para la hoja de `notes.db` (páginas de 4096 bytes):

```sh
mysqlite notes.db '.page 2'
```

```text
page: 2
offset: 4096
type: table leaf
first freeblock: 0
cell count: 3
cell content area: 4043
fragmented free bytes: 0
cell pointers: 4072 4061 4043
```

Y para la raíz interior de la tabla `items` de `pantry.db` (páginas de 512 bytes, con filas borradas):

```text
page: 2
offset: 512
type: table interior
first freeblock: 497
cell count: 4
cell content area: 487
fragmented free bytes: 0
right-most pointer: 8
cell pointers: 507 502 492 487
```

### Errores

| Situación                                                          | stderr contiene                        |
| ------------------------------------------------------------------ | -------------------------------------- |
| N no es un entero entre 1 y el número de páginas                   | `error: invalid page number`           |
| el primer byte no es 2, 5, 10 ni 13 (lista libre, desbordamiento…) | `error: page <N> is not a b-tree page` |

Usa el número de páginas que calculaste en la etapa anterior, incluida su regla de respaldo.

### Cómo implementarlo

1. Escribe una función que devuelva los bytes de la página N y el offset donde empieza su cabecera de B-tree (100 en la página 1, 0 en las demás).
2. Decodifica la cabecera y valida el tipo. El arreglo de punteros empieza en `inicio de cabecera + 8` en las hojas y `+ 12` en las interiores.
3. Guarda esta página decodificada en una estructura propia (tipo, celdas, punteros, puntero derecho): `.cells`, `.records` y las consultas la reutilizarán.

```text
cabecera = 100 si N == 1, si no 0
punteros = cabecera + (12 si es interior, si no 8)
puntero i = u16(página, punteros + 2 × i)
```

### Cómo probar localmente

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(x); INSERT INTO t VALUES ('uno'), ('dos');"
./.shipcode/mysqlite demo.db '.page 1'    # Python: python3 main.py demo.db '.page 1'
./.shipcode/mysqlite demo.db '.page 2'
sh harness/run.sh < escenario.sh          # para repetir una prueba concreta
```

### Depuración

- `.page 1` termina en `is not a b-tree page`: leíste el tipo en el byte 0 en lugar del byte 100.
- Los punteros de una página interior están corridos: su cabecera mide 12 bytes, no 8.
- `offset: 8192` para la página 2 de `notes.db`: la numeración empieza en 1, usa `N - 1`.
- `cell content area: 0` en la página de 65536 bytes: falta el caso especial.
- Sumaste 100 a los punteros de la página 1: ya son relativos al inicio de la página.

### Criterios de aceptación

- ✅ Lee la cabecera de la página 1 después de los 100 bytes del archivo.
- ✅ Ubica una hoja de tabla en el offset (N-1) × tamaño de página.
- ✅ Decodifica una página interior de tabla y su puntero derecho.
- ✅ Decodifica la página 1 cuando es interior (cabecera de 12 bytes en el offset 100).
- ✅ Reconoce una hoja de índice.
- ✅ Reconoce una página interior de índice.
- ✅ Muestra el primer bloque libre que dejan las filas borradas.
- ✅ Interpreta un área de contenido 0 como 65536 en una página vacía.
- ✅ Rechaza una página mayor que el número de páginas.
- ✅ Rechaza la página 0: la numeración empieza en 1.
- ✅ Rechaza una página de la lista libre: no es de B-tree.
