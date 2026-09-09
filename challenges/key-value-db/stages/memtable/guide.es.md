## Memtable Ordenada y Lápidas (Tombstones)

En una arquitectura LSM-Tree, las escrituras en memoria no van a una tabla hash común, sino a una estructura en memoria **ordenada** llamada **Memtable** (típicamente una SkipList o un árbol Red-Black). Mantener las claves ordenadas alfabéticamente en memoria es lo que permite volcarlas a disco de forma ultrarrápida en bloques secuenciales.

### Modelo mental: Orden lexicográfico y marcas de borrado

- Las claves se insertan manteniendo en todo momento el orden lexicográfico de bytes ($A < B < C$).
- **Lápida (Tombstone)**: Cuando se elimina una clave, no se borra inmediatamente el nodo (porque versiones anteriores podrían existir en archivos más antiguos en disco). En su lugar, se inserta una entrada especial llamada _tombstone_ que enmascara cualquier versión previa.

### Tu objetivo en esta etapa

Implementar una Memtable ordenada con soporte de tombstones para `op: "memtable"`.

#### Formato de Entrada

```json
{
  "op": "memtable",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "memtable",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "memtable"` y `fixture`.
2. **Estructura ordenada**:
   - Almacena entradas ordenadas por clave.
   - Si se elimina una clave, márcala con un valor especial o bandera `tombstone = true`.
3. **Emite la salida**: Escribe `{"capability":"memtable","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Mantiene claves en estricto orden lexicográfico.
- ✅ Registra eliminaciones mediante marcadores tombstone.
