## Planificador de Consultas (Query Plan: Index Scan vs Table Scan)

El **planificador de consultas (Query Planner)** decide la estrategia más eficiente para ejecutar una consulta:

- Si la cláusula `WHERE` filtra por una columna que cuenta con un índice secundario, elige **Index Scan** (búsqueda rápida $O(\log N)$ en el índice seguida de lectura de filas por rowid).
- Si no existe un índice compatible, utiliza **Table Scan** (escaneo secuencial $O(N)$ de todas las hojas de la tabla).

### Modelo mental: Selección de estrategia de ejecución

1. Se analiza la consulta SQL: se extrae la columna evaluada en el `WHERE`.
2. Se consultan los índices de la tabla en `sqlite_schema`.
3. Si existe un índice cuya primera columna coincide con la columna filtrada:
   - Se selecciona el plan: `SCAN TABLE ... USING INDEX ...`.
4. De lo contrario:
   - Se selecciona el plan: `SCAN TABLE ...`.

### Tu objetivo en esta etapa

Determinar y reportar el plan de consulta óptimo para `op: "query-plan"`.

#### Formato de Entrada

```json
{
  "op": "query-plan",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "query-plan",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "query-plan"` y `fixture`.
2. **Analiza predicado y esquema**: Comprueba si hay un índice utilizable para la columna filtrada.
3. **Elige la estrategia**: Selecciona Index Scan si es aplicable o Table Scan como alternativa.
4. **Emite la salida**: Escribe `{"capability":"query-plan","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Selecciona Index Scan cuando existe un índice compatible con la consulta.
- ✅ Utiliza Table Scan cuando no hay índice disponible.
