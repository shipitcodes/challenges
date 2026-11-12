## Buscar con un B-tree de índice

Tu `WHERE` ya funciona, pero recorre la tabla entera. Con millones de filas eso es lento aunque solo una cumpla. Un **índice** resuelve justo eso: es otro B-tree, ordenado por la columna indexada, en el que se puede **buscar** la clave en lugar de recorrerlo todo. En esta etapa, cuando existe un índice que sirve, tu consulta lo usa y lee de la tabla solo las filas encontradas.

### Modelo mental: qué guarda un índice

Un [índice](https://www.sqlite.org/fileformat2.html#representation_of_sql_indices "Cada entrada es un registro: columnas indexadas y, al final, el rowid") es un B-tree cuyas entradas son registros `(columnas indexadas…, rowid)`, ordenadas por el [orden de registros](https://www.sqlite.org/fileformat2.html#record_sort_order "Comparación columna por columna: NULL, números, texto, BLOB"): se compara columna por columna, y en cada columna

```text
NULL  <  enteros y reales (por valor numérico)  <  texto (por bytes)  <  BLOB (por bytes)
```

Dos textos se comparan byte a byte; si uno es prefijo del otro, el más corto va antes. Con `.records` ya puedes ver las entradas: la hoja 6 de `shop.db` empieza con `|7` y `|20` (dos clientes sin ciudad) y sigue con `Bogota|3`.

A diferencia de un B-tree de tabla, **las celdas interiores de un índice también son entradas**. Cada entrada aparece una sola vez en todo el árbol: en una hoja o en una celda interior. El subárbol izquierdo de una celda guarda entradas menores que ella, y el puntero derecho, las mayores que la última celda.

```mermaid
---
title: El índice idx_customers_city de shop.db
---
flowchart TD
  root["página 5, interior: la entrada (Quito, 38)"] --> left["página 6, hoja: 41 entradas, de NULL a (Quito, 30)"]
  root --> right["página 7, hoja: (Quito, 46) y las de Rosario"]
```

Buscar `city = 'Quito'` exige mirar las tres páginas: cuatro entradas al final de la hoja izquierda, la celda interior y la primera entrada de la hoja derecha.

### Cuándo se usa un índice

Para una consulta con `WHERE columna = literal`:

1. Si la columna es `rowid` o el alias `INTEGER PRIMARY KEY`, no se usa índice (eso llega en la última etapa).
2. Si no, busca en `sqlite_schema` las filas con `type` igual a `index`, cuyo `tbl_name` es la tabla consultada y cuyo `sql` **no** es NULL. Los índices automáticos de `UNIQUE` o `PRIMARY KEY` se ignoran.
3. Obtén las columnas de cada índice de su `sql` (`CREATE INDEX nombre ON tabla(col1, col2, …)`). Sirve si su **primera** columna es la del `WHERE` (sin distinguir mayúsculas).
4. Si sirven varios, usa el último en el orden del esquema. Si no sirve ninguno, haz el escaneo de la etapa anterior.

Un índice sobre `(customer_id, sku)` sirve para `WHERE customer_id = 9`, pero no para `WHERE sku = 103`.

### Cómo se busca

Compara el literal solo con la **primera columna** de cada entrada:

- En una hoja, las entradas están ordenadas: las iguales al literal están juntas.
- En una página interior, el subárbol izquierdo de la celda `i` solo puede contener la clave si la primera columna de la celda anterior es ≤ literal y la de la celda `i` es ≥ literal. El puntero derecho solo puede contenerla si la última celda es ≤ literal. No bajes a los demás.
- Recorre en orden: subárbol izquierdo, después la celda misma si es igual, después la siguiente. Así obtienes los rowid en el **orden del índice**.

Después, para cada rowid encontrado, **busca la fila en el B-tree de la tabla** bajando desde la raíz: en cada página interior ve a la primera celda cuya clave es ≥ rowid (o al puntero derecho), y en la hoja toma la celda con ese rowid. Es la [búsqueda por índice](https://www.sqlite.org/queryplanner.html#_lookup_by_index "Cómo SQLite usa un índice y luego busca cada fila por rowid") que describe SQLite. No recorras la tabla.

### El contrato

- Con índice, las filas salen en el **orden del índice**: por la columna indexada, luego por las demás columnas del índice y al final por rowid. Para un índice de una columna y una igualdad, eso coincide con el orden de rowid; para uno de varias columnas no siempre, igual que en SQLite sin `ORDER BY`.
- `COUNT(*)` con un `WHERE` que usa índice cuenta las entradas encontradas.
- Sin índice que sirva, todo funciona como en la etapa anterior.

```sh
mysqlite shop.db "SELECT id, name FROM customers WHERE city = 'Quito'"
mysqlite shop.db "SELECT id, sku, qty FROM orders WHERE customer_id = 9"
```

```text
6|Fabian
14|Nicolas
22|Vera
30|Dalia
38|Lucia
46|Ursula
20|101|1
8|104|1
```

El pedido 20 sale antes que el 8 porque el índice está ordenado por `(customer_id, sku)` y su `sku` es menor.

### Cómo comprueban las pruebas que usas el índice

En una base sana, el índice y el escaneo devuelven las mismas filas: para eso sirve un índice. Para distinguirlos desde afuera, una de las bases de prueba es una **copia alterada a propósito** (`shop.db` con el comentario «Deliberately inconsistent copy»): en la tabla, el cliente 23 dice `Bogota`, pero su entrada en el índice sigue diciendo `Puebla`; y el pedido 13 dice `customer_id` 9 en la tabla y 8 en el índice. SQLite real, usando el índice, **no** devuelve al cliente 23 para `city = 'Bogota'`; un escaneo sí. Tu programa debe responder como SQLite. No hace falta volver a comprobar el `WHERE` en la fila leída.

### Cómo probar localmente

```sh
python3 -c "
import sqlite3
c = sqlite3.connect('idx.db'); c.execute('PRAGMA page_size=512')
c.execute('CREATE TABLE p(id INTEGER PRIMARY KEY, color TEXT, n INTEGER)')
c.executemany('INSERT INTO p(color, n) VALUES (?, ?)', [(['rojo', 'azul', 'verde'][i % 3], i) for i in range(200)])
c.execute('CREATE INDEX idx_p_color ON p(color)'); c.commit()"
./.shipcode/mysqlite idx.db .schema
./.shipcode/mysqlite idx.db "SELECT COUNT(*) FROM p WHERE color = 'azul'"
./.shipcode/mysqlite idx.db '.records 1'       # la cuarta columna es la página raíz de cada objeto
sh harness/run.sh < escenario.sh
```

### Depuración

- Falta `38|Lucia` en la búsqueda de `Quito`: ignoras las entradas de las celdas interiores.
- Falta `46|Ursula`: no bajas al puntero derecho cuando la última celda es igual al literal.
- Aparece `23|Walter` en la búsqueda de `Bogota`: todavía haces un escaneo, o usas el índice solo para decidir y después recorres la tabla.
- `8|104|1` sale antes que `20|101|1`: ordenaste por rowid en lugar de respetar el orden del índice.
- Error al comparar con las entradas NULL del inicio: NULL es menor que cualquier texto.
- `stores` devuelve basura: usaste el índice de `customers`; filtra por `tbl_name`.

### Criterios de aceptación

- ✅ Responde con el índice: no ve la fila que solo un escaneo encontraría.
- ✅ Encuentra entradas en una hoja, en una celda interior y en la hoja siguiente.
- ✅ Encuentra una clave que solo está en la hoja derecha.
- ✅ Salta las claves NULL, que van antes que cualquier texto.
- ✅ No devuelve filas para una clave ausente entre dos existentes.
- ✅ Usa la primera columna de un índice de dos columnas y respeta el orden del índice.
- ✅ Cuenta con el índice, no con un escaneo.
- ✅ No usa el índice de otra tabla con una columna del mismo nombre.
