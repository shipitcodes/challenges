## Lectura entre Múltiples Niveles (Merged Reads)

En un LSM-Tree, un valor puede encontrarse en la Memtable activa o en cualquiera de las múltiples SSTables generadas a lo largo del tiempo. Una lectura (`get`) debe buscar a través de todos los niveles en orden cronológico estricto (del más reciente al más antiguo) para devolver la versión visible correcta.

### Modelo mental: Cascada de búsqueda temporal

Orden de búsqueda para una clave $K$:

1. **Memtable activa**: Si $K$ está presente, es la versión más reciente.
   - Si es un valor: se devuelve inmediatamente.
   - Si es una lápida (_tombstone_): la clave fue borrada; se retorna `not_found` inmediatamente sin buscar en disco.
2. **SSTables más recientes (Nivel 0)**: Se busca de la más nueva a la más antigua.
3. **SSTables de niveles superiores**: Se continúa hacia niveles más antiguos.
4. Si se agotan todos los niveles sin encontrar la clave, se retorna `not_found`.

### Tu objetivo en esta etapa

Implementar la resolución unificada de lecturas respetando la precedencia temporal para `op: "merged-reads"`.

#### Formato de Entrada

```json
{
  "op": "merged-reads",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "merged-reads",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "merged-reads"` y `fixture`.
2. **Aplica el orden de precedencia**:
   - Revisa primero la Memtable.
   - Si no está, revisa las SSTables en orden de creación descendente.
   - Detén la búsqueda en cuanto encuentres la clave o una lápida.
3. **Emite la salida**: Escribe `{"capability":"merged-reads","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Devuelve siempre la versión más reciente de la clave.
- ✅ Respeta los tombstones impidiendo lecturas de versiones obsoletas en disco.
