## Plan de consulta

Tu lector ya tiene tres formas de llegar a las filas: el escaneo completo, la búsqueda en un índice y la búsqueda de una fila por rowid (la usas después de cada entrada del índice). En esta última etapa la búsqueda por rowid se vuelve un camino propio para `WHERE id = …`, y agregas `EXPLAIN QUERY PLAN`, que muestra qué camino eligió tu planificador sin ejecutar la consulta.

### Modelo mental: el planificador

Un [planificador de consultas](https://www.sqlite.org/queryplanner.html "Cómo decide SQLite entre escanear y buscar") elige el camino más barato para responder. El tuyo sigue estas reglas, en orden:

```mermaid
---
title: Reglas del planificador de mysqlite
---
flowchart TD
  q["SELECT ... FROM t [WHERE col = literal]"] --> w{"¿hay WHERE?"}
  w -- no --> scan["SCAN t"]
  w -- sí --> r{"¿col es rowid o el alias INTEGER PRIMARY KEY?"}
  r -- sí --> rowid["SEARCH t USING INTEGER PRIMARY KEY (rowid=?)"]
  r -- no --> i{"¿un índice de t empieza por col?"}
  i -- sí --> idx["SEARCH t USING INDEX índice (col=?)"]
  i -- no --> scan
```

La regla del índice es la de la etapa anterior: solo índices con `sql` no NULL de la misma tabla; si sirven varios, el último del esquema.

La [búsqueda por rowid](https://www.sqlite.org/queryplanner.html#_lookup_by_rowid "Bajar por el B-tree de la tabla comparando claves rowid") baja por **un solo camino** del B-tree de la tabla: en cada página interior, la primera celda cuya clave es ≥ al rowid buscado (o el puntero derecho), y en la hoja, la celda con ese rowid. Devuelve cero o una fila. Como en la etapa «Escaneo y filtro», el rowid se compara con literales enteros.

### El contrato de `EXPLAIN QUERY PLAN`

`EXPLAIN QUERY PLAN <consulta>` acepta cualquier consulta de las etapas anteriores (las palabras clave no distinguen mayúsculas), resuelve tabla y columnas igual que si fuera a ejecutarla, y en lugar de las filas imprime **una línea**:

| Plan               | Línea                                                |
| ------------------ | ---------------------------------------------------- |
| escaneo completo   | `SCAN <tabla>`                                       |
| búsqueda por rowid | `SEARCH <tabla> USING INTEGER PRIMARY KEY (rowid=?)` |
| búsqueda en índice | `SEARCH <tabla> USING INDEX <índice> (<columna>=?)`  |

- `<tabla>` se escribe **como aparece en la consulta**; `<índice>`, como está en `sqlite_schema`; `<columna>`, como se declaró en `CREATE TABLE`. Así lo hace el [EXPLAIN QUERY PLAN de SQLite](https://www.sqlite.org/eqp.html#table_and_index_scans "Formato de las líneas SCAN y SEARCH").
- Los errores son los de una consulta normal: `error: no such table: …`, `error: no such column: …`.

```sh
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers WHERE city = 'Lima'"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers WHERE id = 7"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT qty FROM orders WHERE sku = 103"
mysqlite shop.db "explain query plan select NAME from CUSTOMERS where CITY = 'Lima'"
```

```text
SCAN customers
SEARCH customers USING INDEX idx_customers_city (city=?)
SEARCH customers USING INTEGER PRIMARY KEY (rowid=?)
SCAN orders
SEARCH CUSTOMERS USING INDEX idx_customers_city (city=?)
```

Diferencias deliberadas con SQLite, que las pruebas evitan:

- La CLI `sqlite3` agrega una cabecera `QUERY PLAN` y prefijos de árbol; aquí solo va la línea del plan.
- SQLite escribe `USING COVERING INDEX` cuando el índice basta para responder (por ejemplo, si solo pides columnas indexadas o el rowid) y puede recorrer un índice en lugar de la tabla para un `COUNT(*)` sin `WHERE`. Tu planificador siempre lee la tabla y nunca escribe `COVERING`.
- SQLite también usa los índices automáticos de `UNIQUE` y `PRIMARY KEY`; el tuyo los ignora.

### El contrato de la ejecución

Las consultas se ejecutan con el plan elegido. Para `WHERE` sobre el rowid, eso significa una búsqueda: la prueba usa una copia de `deep.db` **alterada a propósito** en la que la hoja de la fila `s03` también dice tener el id de `s40`. SQLite, que baja por un solo camino, devuelve una fila; un escaneo encontraría dos.

```sh
mysqlite deep.db "SELECT id, sensor FROM readings WHERE id = 1152921504606886976"
```

```text
1152921504606886976|s40
```

### Cómo implementarlo

1. Separa la consulta en tres fases: analizar, **planificar** (devuelve el camino y, si aplica, el índice) y ejecutar. `EXPLAIN QUERY PLAN` solo hace las dos primeras.
2. Reutiliza la búsqueda por rowid de la etapa anterior como camino completo.
3. Conserva el nombre de la tabla tal como se escribió en la consulta para la línea del plan.

### Cómo probar localmente

```sh
sqlite3 demo.db "CREATE TABLE t(id INTEGER PRIMARY KEY, a, b); CREATE INDEX t_a ON t(a);"
./.shipcode/mysqlite demo.db "EXPLAIN QUERY PLAN SELECT b FROM t WHERE a = 1"
sqlite3 demo.db "EXPLAIN QUERY PLAN SELECT b FROM t WHERE a = 1"    # compara la línea del plan
sh harness/run.sh < escenario.sh
```

### Depuración

- `SEARCH customers USING INDEX … (rowid=?)` para `WHERE id = 7`: evalúa la regla del rowid antes que la de índices.
- `SEARCH orders USING INDEX …` para `WHERE sku = 103`: el índice solo sirve si empieza por esa columna.
- `SEARCH customers` en minúsculas para una consulta escrita `CUSTOMERS`: usa el nombre de la consulta, no el del esquema.
- `(CITY=?)`: la columna va como se declaró en la tabla.
- Dos filas con el mismo id en `deep.db`: todavía escaneas la tabla para el rowid.

### Criterios de aceptación

- ✅ Sin WHERE el plan es SCAN.
- ✅ Una columna indexada produce `SEARCH ... USING INDEX`.
- ✅ La columna INTEGER PRIMARY KEY produce una búsqueda por rowid.
- ✅ `WHERE rowid = N` produce una búsqueda por rowid.
- ✅ Una columna sin índice produce SCAN.
- ✅ La segunda columna de un índice no permite buscar: SCAN.
- ✅ La primera columna de un índice de dos columnas sí permite buscar.
- ✅ Ignora los índices de otras tablas.
- ✅ Escribe la tabla como en la consulta y la columna como se declaró.
- ✅ `EXPLAIN QUERY PLAN` también informa `error: no such table`.
- ✅ Busca por rowid bajando un solo camino: no ve la hoja que lo repite.
- ✅ Cuenta con la búsqueda por rowid.
- ✅ No devuelve filas para rowids ausentes, entre y por debajo de los existentes.

### Lo que construiste

`mysqlite` ya lee archivos SQLite reales: cabecera, páginas, varints, registros, desbordamientos, esquema, B-trees de tabla e índice y un planificador con tres caminos. Si quieres seguir: rangos (`<`, `>`, `BETWEEN`) sobre índices, `AND`, `ORDER BY` que aproveche un índice, índices cubrientes o tablas `WITHOUT ROWID`.
