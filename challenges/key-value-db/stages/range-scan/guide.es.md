## Escaneos por Rango (Range Scans e Iterador K-Way Merge)

Además de buscar claves individuales, las bases de datos deben poder iterar sobre rangos ordenados de claves: `Scan(startKey, endKey)`. Dado que las claves están dispersas entre la Memtable y varias SSTables, se utiliza un iterador de fusión múltiple (**K-Way Merge**).

### Modelo mental: Cola de prioridad / Fusión ordenada de iteradores

1. Se abre un iterador ordenado sobre la Memtable y sobre cada SSTable relevante.
2. Se colocan las cabezas de los iteradores en una cola de prioridad (min-heap) ordenada por clave.
3. En cada paso:
   - Se extrae la menor clave.
   - Si la misma clave aparece en múltiples iteradores (diferentes versiones), se toma únicamente la versión del iterador más reciente y se descartan las versiones obsoletas.
   - Si la versión más reciente es una lápida (_tombstone_), se omite la clave.
   - De lo contrario, se emite el par `[clave, valor]`.

### Tu objetivo en esta etapa

Implementar escaneos ordenados por rango sobre múltiples niveles para `op: "range-scan"`.

#### Formato de Entrada

```json
{
  "op": "range-scan",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "range-scan",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "range-scan"` y `fixture`.
2. **Fusiona iteradores**: Combina las fuentes ordenadas deduplicando claves repetidas según precedencia temporal.
3. **Filtra por rango**: Emite solo las claves dentro del intervalo solicitado omitiendo tombstones.
4. **Emite la salida**: Escribe `{"capability":"range-scan","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Itera pares clave-valor en estricto orden lexicográfico.
- ✅ Deduplica versiones obsoletas devolviendo únicamente el valor vigente.
