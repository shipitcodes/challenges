## Escaneo Completo de Tablas y Filtrado (Full Table Scan)

Para resolver una consulta sin índices, el motor realiza un **escaneo secuencial de la tabla (Table Scan)**: visita todas las páginas hoja del árbol B-tree de la tabla, decodifica cada registro, evalúa el predicado `WHERE` y proyecta las columnas solicitadas.

### Modelo mental: Recorrido del árbol B-tree

1. Se obtiene la `rootpage` de la tabla desde `sqlite_schema`.
2. Si la página es interior (`0x05`):
   - Se recorren recursivamente todas sus páginas hijas.
3. Si la página es hoja (`0x0d`):
   - Se decodifica cada celda como un registro.
   - Si se especificó un `WHERE`, se comprueba si el registro cumple la condición.
   - Si cumple, se proyectan las columnas solicitadas para el resultado final.

### Tu objetivo en esta etapa

Implementar el escaneo completo de tablas y evaluación de predicados para `op: "table-scan"`.

#### Formato de Entrada

```json
{
  "op": "table-scan",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "table-scan",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "table-scan"` y `fixture`.
2. **Recorre hojas B-tree**: Visita todas las páginas hoja de la tabla.
3. **Filtra y proyecta**: Aplica el filtro `WHERE` y extrae las columnas requeridas.
4. **Emite la salida**: Escribe `{"capability":"table-scan","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Recorre todas las hojas del B-tree de la tabla.
- ✅ Filtra registros según el predicado y proyecta columnas.
