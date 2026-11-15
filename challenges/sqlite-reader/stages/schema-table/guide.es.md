## La tabla sqlite_schema

Ya decodificas registros de cualquier página. El primer registro que de verdad necesita un lector es el **esquema**: la lista de tablas, índices y triggers, con la página raíz de cada uno. Ahora agregas `.tables` y `.schema`, que lo leen.

### Modelo mental: el esquema también es una tabla

El esquema se guarda en una tabla especial, [`sqlite_schema`](https://www.sqlite.org/fileformat2.html#storage_of_the_sql_database_schema "Tabla interna con una fila por tabla, índice, vista y trigger") (antes llamada `sqlite_master`), cuyo B-tree empieza siempre en la **página 1**. Cada fila tiene cinco columnas:

| Columna    | Contenido                                                        |
| ---------- | ---------------------------------------------------------------- |
| `type`     | `table`, `index`, `view` o `trigger`                             |
| `name`     | nombre del objeto                                                |
| `tbl_name` | tabla a la que pertenece (para un índice o un trigger, su tabla) |
| `rootpage` | página raíz de su B-tree; 0 para vistas y triggers               |
| `sql`      | la sentencia `CREATE` tal como se escribió, o NULL               |

Puedes verlo con lo que ya tienes: `mysqlite tasks.db '.records 1'` imprime

```text
table|tasks|tasks|2|CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, what TEXT)
table|sqlite_sequence|sqlite_sequence|3|CREATE TABLE sqlite_sequence(name,seq)
table|Tags|Tags|4|CREATE TABLE Tags(name TEXT UNIQUE)
index|sqlite_autoindex_Tags_1|Tags|5|
table|archive|archive|6|CREATE TABLE archive(task_id INTEGER, done_on TEXT)
```

Dos detalles importan:

- Los nombres que empiezan con `sqlite_` son [objetos internos](https://www.sqlite.org/fileformat2.html#internal_schema_objects "Tablas e índices que SQLite crea por su cuenta"): `sqlite_sequence` (la crea `AUTOINCREMENT`) o los índices automáticos de `UNIQUE` y `PRIMARY KEY`.
- Los índices automáticos tienen `sql` **NULL**: no hay una sentencia `CREATE INDEX` que mostrar.

En esta etapa el esquema cabe en la página 1, que es una hoja. En la siguiente aprenderás a leerlo cuando ocupa varias páginas.

### El contrato de `.tables`

Imprime, una por línea, el `name` de cada fila con `type` igual a `table` cuyo nombre **no** empieza con `sqlite_`, ordenadas por sus **bytes** (las mayúsculas van antes que las minúsculas). A diferencia de `sqlite3`, no incluye vistas ni las acomoda en columnas.

```sh
mysqlite tasks.db .tables
```

```text
Tags
archive
tasks
```

### El contrato de `.schema`

Imprime el `sql` de cada fila cuyo `sql` no es NULL, **en el orden en que están en `sqlite_schema`**, seguido de `;`. El texto se copia sin cambios, con sus saltos de línea. Incluye `sqlite_sequence` porque su `sql` no es NULL.

```sh
mysqlite garden.db .schema
```

```text
CREATE TABLE plants(
  name TEXT,
  bed INTEGER
);
CREATE TABLE beds(id INTEGER PRIMARY KEY, sun TEXT);
CREATE INDEX idx_plants_bed ON plants(bed);
CREATE TRIGGER plants_need_bed BEFORE INSERT ON plants WHEN NEW.bed IS NULL BEGIN SELECT RAISE(ABORT, 'bed?'); END;
```

Si no hay tablas, ninguno de los dos comandos imprime nada (código 0).

### Cómo implementarlo

1. Escribe una función que devuelva las filas del esquema: decodifica cada celda de la página 1 con lo que hiciste en `.records`. Si un registro tuviera menos de cinco valores, completa con NULL.
2. Para `.tables`, filtra y ordena por bytes ([ordenar cadenas](ref:sort-strings "Ordenar cadenas comparando sus bytes o puntos de código")). Para nombres ASCII basta la comparación normal de cadenas.
3. Para `.schema`, conserva el orden de las celdas.
4. Guarda la función: las consultas `SELECT` la usarán para encontrar la página raíz de una tabla.

### Cómo probar localmente

```sh
sqlite3 demo.db "CREATE TABLE b(x); CREATE TABLE A(y UNIQUE); CREATE INDEX ib ON b(x);"
./.shipcode/mysqlite demo.db .tables
./.shipcode/mysqlite demo.db .schema
sqlite3 demo.db .schema               # misma información en formato de sqlite3
sh harness/run.sh < escenario.sh
```

### Depuración

- Aparece una línea `;` sola: imprimiste el `sql` NULL de un índice automático.
- Aparece `sqlite_sequence` en `.tables`: falta excluir los nombres `sqlite_`.
- `archive` antes que `Tags`: ordenaste sin distinguir mayúsculas; se ordena por bytes.
- Aparecen índices o triggers en `.tables`: filtra por `type`, no por `rootpage`.

### Criterios de aceptación

- ✅ Lista la única tabla de la base.
- ✅ Ordena las tablas y omite índices y triggers.
- ✅ Ordena por bytes (mayúsculas primero) y oculta `sqlite_sequence`.
- ✅ Imprime la sentencia CREATE seguida de `;`.
- ✅ Imprime tablas, índice y trigger en el orden del esquema, con el SQL multilínea intacto.
- ✅ Omite los índices automáticos, cuyo `sql` es NULL.
- ✅ No imprime nada en `.tables` ni en `.schema` si no hay tablas.
