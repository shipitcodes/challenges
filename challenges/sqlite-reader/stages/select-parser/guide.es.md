## SELECT con columnas

Ya recorres tablas completas y respondes `SELECT COUNT(*)`. Ahora agregas las consultas que devuelven filas: `SELECT *` y `SELECT columna, columna FROM tabla`. Para eso necesitas dos piezas nuevas: un parser de `SELECT` un poco más general y saber **qué columna es cuál** leyendo la sentencia `CREATE TABLE` guardada en el esquema.

### La gramática que aceptas

```text
consulta  := SELECT resultado FROM nombre [;]
resultado := * | COUNT(*) | nombre {, nombre}
nombre    := letra o _ seguido de letras, dígitos o _
```

- Las palabras clave y los nombres de tabla y columna **no distinguen mayúsculas**.
- Puede haber espacios o saltos de línea entre elementos.
- No hay alias, expresiones, comillas dobles en nombres ni `ORDER BY`: son parte de un [SELECT completo](https://www.sqlite.org/lang_select.html "Sintaxis completa de SELECT en SQLite"), pero no de este proyecto.

### Modelo mental: columnas a partir de CREATE TABLE

El registro guarda los valores **por posición**: la columna 0, la 1, la 2… El nombre de cada posición solo aparece en el `sql` del esquema. Para obtener la lista de columnas:

1. Toma el texto entre el primer `(` y su `)` correspondiente.
2. Pártelo en las comas **de primer nivel**: ignora las que estén dentro de paréntesis (`DECIMAL(6,2)`, `CHECK (pages > 0)`) o de comillas.
3. Cada parte que empiece con `CONSTRAINT`, `PRIMARY`, `UNIQUE`, `CHECK` o `FOREIGN` es una restricción de tabla: no es columna.
4. En las demás, la primera palabra es el nombre de la columna. Su posición en esta lista es su posición en el registro.

Por ejemplo, en `books`:

```sql
CREATE TABLE books(
  isbn TEXT PRIMARY KEY,
  Title TEXT NOT NULL,
  price DECIMAL(6,2) DEFAULT 0,
  pages INT CHECK (pages > 0),
  UNIQUE (Title, isbn)
)
```

las columnas son `isbn` (0), `Title` (1), `price` (2) y `pages` (3).

### Modelo mental: el rowid y su alias

Cada fila tiene un **rowid**, la clave de su B-tree. Una columna cuyo tipo declarado es exactamente `INTEGER` y que lleva `PRIMARY KEY` en su definición es un [alias del rowid](https://www.sqlite.org/lang_createtable.html#rowid "Solo INTEGER PRIMARY KEY se vuelve alias del rowid; INT PRIMARY KEY no"): el registro guarda NULL y el valor real es el rowid. El tipo declarado son las palabras entre el nombre y la primera palabra de restricción (`PRIMARY`, `NOT`, `NULL`, `UNIQUE`, `CHECK`, `DEFAULT`, `COLLATE`, `REFERENCES`, `CONSTRAINT`, `GENERATED`, `AS`). Ojo: `id INT PRIMARY KEY` **no** es alias; su valor está en el registro.

El valor de una columna en una fila se obtiene así:

| Columna pedida                           | Valor                                        |
| ---------------------------------------- | -------------------------------------------- |
| el alias `INTEGER PRIMARY KEY`           | el rowid                                     |
| `rowid`, si ninguna columna se llama así | el rowid                                     |
| cualquier otra columna en la posición k  | el valor k del registro, o NULL si no existe |

El último caso cubre las filas escritas antes de un `ALTER TABLE ADD COLUMN`: su registro es más corto y las columnas que faltan valen NULL.

### El contrato

- Una línea por fila, en **orden de rowid** (el orden del recorrido), con los valores unidos por `|` y el formato de la etapa «Formato de registro».
- `SELECT *` devuelve todas las columnas en el orden de `CREATE TABLE`; la columna alias muestra el rowid.
- Una tabla sin filas no imprime nada.
- Errores: `error: no such table: <nombre>`, `error: no such column: <nombre como se escribió>` y, si la consulta no sigue la gramática, un mensaje que empiece con `error: syntax error`.

```sh
mysqlite notes.db 'SELECT * FROM notes'
mysqlite garden.db 'SELECT rowid, name FROM plants'
mysqlite library.db 'SELECT id, name, phone FROM members'
mysqlite library.db 'SELECT id, isbn, member FROM loans'
```

```text
1|shopping|milk, eggs
2|ideas|
3|todo|call Ana
1|tomato
2|basil
3|mint
4|chili
3|Rosa|
8|Tomas|
21|O'Hara|
34|Vera|555-0134
7|978-8437|8
9|978-0307|21
12|978-8437|34
```

### Cómo implementarlo

1. Extiende el parser de la etapa anterior para producir una estructura `{columnas o * o COUNT, tabla}`.
2. Busca la tabla en el esquema (ya lo haces para `COUNT(*)`) y obtén sus columnas de `sql`, con la marca de alias.
3. Resuelve cada nombre pedido a «rowid» o «posición k» **antes** de recorrer la tabla, para informar `no such column` sin imprimir filas.
4. Recorre la tabla con la función de la etapa anterior, decodifica cada registro y proyecta.

### Cómo probar localmente

```sh
sqlite3 demo.db "CREATE TABLE t(id INTEGER PRIMARY KEY, a TEXT, b DECIMAL(6,2)); INSERT INTO t VALUES (10, 'x', 1.5);"
./.shipcode/mysqlite demo.db 'SELECT b, id, a FROM t'
sqlite3 demo.db 'SELECT b, id, a FROM t'      # mismo resultado en modo lista
sh harness/run.sh < escenario.sh
```

### Depuración

- La columna `id` sale vacía: no tradujiste el alias `INTEGER PRIMARY KEY` al rowid.
- `loans` muestra `1|…`, `2|…`: trataste `INT PRIMARY KEY` como alias.
- En `books`, `pages` muestra el precio: partiste en la coma de `DECIMAL(6,2)`.
- Aparece una columna `UNIQUE`: no saltaste la restricción de tabla.
- Error o caída en `members`: el registro tiene menos valores que columnas; devuelve NULL.

### Criterios de aceptación

- ✅ `SELECT *` muestra todas las columnas en orden de rowid.
- ✅ Proyecta columnas en el orden pedido, a lo largo de varias hojas.
- ✅ La columna INTEGER PRIMARY KEY devuelve el rowid.
- ✅ INT PRIMARY KEY no es alias del rowid: su valor está en el registro.
- ✅ Selecciona `rowid` en una tabla sin alias.
- ✅ Las columnas añadidas después valen NULL en filas anteriores.
- ✅ Entiende tipos con paréntesis, restricciones y restricciones de tabla.
- ✅ Resuelve nombres de columna y tabla sin distinguir mayúsculas.
- ✅ Imprime REAL, BLOB, NULL y una clave INT guardada.
- ✅ Recorre en orden todas las filas de un árbol de tres niveles.
- ✅ Informa `error: no such column`.
- ✅ Informa `error: syntax error` ante un SELECT sin columnas.
