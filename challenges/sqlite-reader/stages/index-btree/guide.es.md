## Búsqueda mediante Índices B-Tree (Index B-Tree Lookup)

Un **índice secundario** es un árbol B-tree separado cuyas celdas contienen la clave indexada seguida del `rowid` correspondiente en la tabla principal.

### Modelo mental: Búsqueda binaria por clave en el índice

1. Se obtiene la página raíz del índice desde `sqlite_schema`.
2. En cada página de índice (`0x02` interior o `0x0a` hoja):
   - Se realiza búsqueda binaria comparando la clave buscada con las claves de las celdas.
   - En hojas (`0x0a`): se localizan las entradas que coinciden exactamente y se extraen los `rowid` asociados.
3. Con los `rowid` obtenidos, se puede acceder directamente a los registros de la tabla principal sin escanear todas las páginas hoja.

### Tu objetivo en esta etapa

Buscar claves en árboles de índice para obtener rowids asociados en `op: "index-btree"`.

#### Formato de Entrada

```json
{
  "op": "index-btree",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "index-btree",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "index-btree"` y `fixture`.
2. **Navega el árbol de índice**: Realiza búsqueda binaria por clave en páginas `0x02` y `0x0a`.
3. **Extrae rowids**: Recupera los rowids asociados a la clave buscada.
4. **Emite la salida**: Escribe `{"capability":"index-btree","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Busca claves mediante búsqueda binaria en el B-tree de índice.
- ✅ Obtiene los rowids correspondientes de la tabla principal.
