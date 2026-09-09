## La Tabla de Esquema del Sistema (sqlite_schema)

La página 1 de una base de datos SQLite siempre contiene la tabla del sistema `sqlite_schema` (antiguamente llamada `sqlite_master`). Esta tabla almacena las definiciones de todas las tablas e índices creados en la base de datos.

### Modelo mental: Columnas de sqlite_schema

Cada fila de la tabla de esquema contiene 5 columnas:

1. `type`: Cadena (`"table"`, `"index"`, `"view"` o `"trigger"`).
2. `name`: Nombre de la tabla o índice (ej. `"users"`).
3. `tbl_name`: Nombre de la tabla asociada (ej. `"users"`).
4. `rootpage`: Número entero de la página raíz donde inicia el árbol B-tree de esa tabla.
5. `sql`: La sentencia DDL textual utilizada para crear la tabla (ej. `CREATE TABLE users (id integer, name text)`).

### Tu objetivo en esta etapa

Leer y extraer los metadatos de las tablas desde `sqlite_schema` para `op: "schema-table"`.

#### Formato de Entrada

```json
{
  "op": "schema-table",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "schema-table",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "schema-table"` y `fixture`.
2. **Lee la página 1**: Parsea las celdas de la tabla de esquema en la página 1.
3. **Extrae metadatos**: Obtén el nombre de las tablas y sus correspondientes `rootpage`.
4. **Emite la salida**: Escribe `{"capability":"schema-table","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Extrae nombres de tablas y números de página raíz del esquema.
- ✅ Parsea la definición SQL de cada tabla.
