## Parser de Consultas SELECT Básicas

Para responder consultas SQL sobre la base de datos, se requiere un parser que interprete sentencias del tipo:
`SELECT col1, col2 FROM tabla WHERE col3 = 'valor'`.

### Modelo mental: Componentes sintácticos de la consulta

1. **Lista de proyección (`SELECT ...`)**: Nombres de las columnas solicitadas separados por coma, o `*` para todas las columnas.
2. **Nombre de la tabla (`FROM ...`)**: Identificador de la tabla a consultar.
3. **Cláusula WHERE condicional (opcional)**: Filtro de igualdad con la forma `<columna> = <literal>`.

### Tu objetivo en esta etapa

Parsear consultas SELECT extrayendo proyección, tabla y cláusula WHERE para `op: "select-parser"`.

#### Formato de Entrada

```json
{
  "op": "select-parser",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "select-parser",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "select-parser"` y `fixture`.
2. **Parsea tokens SQL**:
   - Extrae columnas seleccionadas.
   - Extrae nombre de tabla.
   - Si existe `WHERE`, extrae el nombre de columna y el valor comparado.
3. **Emite la salida**: Escribe `{"capability":"select-parser","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Parsea proyecciones de columnas y nombres de tablas.
- ✅ Extrae condiciones de igualdad en cláusulas WHERE.
