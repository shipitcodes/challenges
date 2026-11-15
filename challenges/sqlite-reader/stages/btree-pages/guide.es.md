## B-trees de varias páginas

Hasta ahora todo cabía en una página: una hoja de tabla, el esquema en la página 1, registros cortos. Las bases reales no: una tabla con miles de filas ocupa muchas hojas unidas por páginas interiores, y un texto largo no cabe en su celda. En esta etapa recorres **B-trees completos** y reúnes **payloads que continúan en páginas de desbordamiento**. Con eso respondes tu primera consulta SQL: `SELECT COUNT(*) FROM tabla`.

### Modelo mental: recorrer un B-tree de tabla

Una página interior de tabla tiene celdas `(hija izquierda, clave)` y un puntero derecho. Todas las filas con rowid ≤ clave están bajo esa hija; las mayores que la última clave, bajo el puntero derecho. Por eso un **recorrido en orden** visita las hojas en orden de rowid:

```text
recorrer(página):
    si es hoja: entregar sus celdas en orden
    si es interior:
        para cada celda: recorrer(hija izquierda)
        recorrer(puntero derecho)
```

El árbol puede tener cualquier profundidad. `deep.db` tiene tres niveles: 45 filas, una por hoja.

```mermaid
---
title: Los tres niveles de la tabla readings en deep.db
---
flowchart TD
  root["página 2: interior, 1 celda"] --> left["página 38: interior, 17 celdas"]
  root --> right["página 39: interior, 26 celdas"]
  left --> l1["18 hojas: páginas 3 a 20"]
  right --> l2["27 hojas: páginas 21 a 37 y 40 a 49"]
```

`sqlite_schema` también es un B-tree de tabla con raíz en la página 1. Cuando hay muchas tablas, la página 1 se vuelve interior y el esquema se reparte en varias hojas: `.tables`, `.schema` y la búsqueda de tablas deben recorrerlo igual.

### Modelo mental: páginas de desbordamiento

Si un payload es demasiado grande, la celda guarda solo una parte («local») y el resto sigue en una cadena de [páginas de desbordamiento](https://www.sqlite.org/fileformat2.html#cell_payload_overflow_pages "Cómo se reparte un payload grande entre la celda y una cadena de páginas"). El reparto es exacto y depende del **tamaño útil** `U = tamaño de página − bytes reservados` (todas las divisiones son enteras):

```text
X = U − 35                          (hoja de tabla)
X = (U − 12) × 64 / 255 − 23        (páginas de índice)
M = (U − 12) × 32 / 255 − 23
si P ≤ X: todo el payload está en la celda
si no:
    K = M + (P − M) mod (U − 4)
    local = K si K ≤ X, si no M
```

Tras los `local` bytes, la celda tiene 4 bytes con el número de la primera página de desbordamiento. Cada página de desbordamiento empieza con 4 bytes que indican la siguiente (0 = última) y luego trae hasta `U − 4` bytes del payload. La cabecera del registro siempre queda en la parte local.

Ejemplos reales de las pruebas:

| Base       | U   | Payload P | X   | M   | K                       | Local | Desbordamiento        |
| ---------- | --- | --------- | --- | --- | ----------------------- | ----- | --------------------- |
| archive.db | 512 | 589       | 477 | 39  | 39 + 550 mod 508 = 81   | 81    | 508 bytes en 1 página |
| archive.db | 512 | 1517      | 477 | 39  | 39 + 1478 mod 508 = 501 | 39    | 508 + 508 + 462 bytes |
| vault.db   | 504 | 658       | 469 | 38  | 38 + 620 mod 500 = 158  | 158   | 500 bytes en 1 página |

### El contrato de esta etapa

**`SELECT COUNT(*) FROM <tabla>`** imprime el número de filas de la tabla en una línea. Por ahora es la única forma SQL que aceptas:

- Las palabras clave y el nombre de la tabla no distinguen mayúsculas (`select count(*) from PLANTS`). Puede haber espacios o saltos de línea entre los elementos, y un `;` final opcional.
- La tabla se busca en `sqlite_schema` entre las filas con `type` igual a `table`, comparando el nombre sin distinguir mayúsculas.
- Si no existe: `error: no such table: <nombre como se escribió>`.

```sh
mysqlite pantry.db 'SELECT COUNT(*) FROM items'
mysqlite deep.db 'SELECT COUNT(*) FROM readings'
```

```text
70
45
```

Para contar no necesitas decodificar registros: basta sumar el número de celdas de cada hoja.

Los comandos de las etapas anteriores ahora trabajan con datos de varias páginas:

- `.tables` y `.schema` recorren todo el B-tree de `sqlite_schema`.
- `.records` y `.schema` imprimen los valores completos aunque continúen en páginas de desbordamiento.
- `.cells` no cambia: `payload=` ya era el tamaño total.

### Cómo implementarlo

1. Escribe un recorrido del B-tree de tabla que entregue `(rowid, payload)` de cada fila en orden. Úsalo para el esquema, para `COUNT(*)` y, en las etapas siguientes, para `SELECT`.
2. Escribe una función que, dada una celda, devuelva el payload completo: calcula la parte local con las fórmulas y sigue la cadena de desbordamiento.
3. Empieza el parser de SQL con un tokenizador: palabras (letras, dígitos y `_`), números, cadenas entre comillas simples y los símbolos `* ( ) , = ; -`. Esta etapa solo necesita `SELECT COUNT ( * ) FROM nombre`; la siguiente lo generaliza.

### Cómo probar localmente

```sh
python3 -c "
import sqlite3
c = sqlite3.connect('grande.db'); c.execute('PRAGMA page_size=512')
c.execute('CREATE TABLE t(id INTEGER PRIMARY KEY, texto TEXT)')
c.executemany('INSERT INTO t(texto) VALUES (?)', [('x' * (i * 7),) for i in range(300)])
c.commit()"
./.shipcode/mysqlite grande.db 'SELECT COUNT(*) FROM t'      # 300
./.shipcode/mysqlite grande.db '.page 2'                       # raíz interior
sh harness/run.sh < escenario.sh
```

### Depuración

- `COUNT(*)` da el número de celdas de la raíz: no bajas a las hojas.
- Funciona con dos niveles pero no con tres: tu recorrido no es recursivo.
- Falta la última parte de la tabla: olvidaste el puntero derecho.
- `.tables` en `atlas.db` lista solo unas tablas: no recorres el esquema cuando la página 1 es interior.
- Texto largo cortado o con basura: revisa `X`, `M` y `K`; usa el tamaño **útil**, no el tamaño de página, y salta los 4 bytes del enlace en cada página de desbordamiento.

### Criterios de aceptación

- ✅ Cuenta las filas de una tabla de una sola página.
- ✅ Cuenta filas bajo una raíz interior (dos niveles).
- ✅ Cuenta filas en un árbol de tres niveles.
- ✅ Cuenta 0 en una tabla vacía.
- ✅ Acepta palabras clave y nombres sin distinguir mayúsculas, y un `;` final.
- ✅ Informa `error: no such table`.
- ✅ Lista tablas de un esquema repartido en varias páginas.
- ✅ Encuentra una tabla definida en la última hoja del esquema.
- ✅ Reúne payloads que siguen en una y en tres páginas de desbordamiento.
- ✅ Calcula el desbordamiento con el tamaño útil (sin bytes reservados).
- ✅ Imprime una sentencia CREATE que no cabe en la página 1.
