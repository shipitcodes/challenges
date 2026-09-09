## Volcado a Disco: Escribir SSTables (Sorted String Tables)

Cuando la Memtable alcanza cierto tamaño límite (ej. 2 MB o 4 MB), se congela y se vuelca secuencialmente a disco como un archivo inmutable llamado **SSTable (Sorted String Table)**.

### Modelo mental: Estructura física de una SSTable

Al escribir la SSTable:

1. Las entradas de la Memtable se recorren en orden estricto de clave.
2. Cada entrada se escribe en el bloque de datos: `[key_len, key, val_len, value]`.
3. Al finalizar el volcado, el archivo queda sellado como inmutable (nunca se modifica in-situ; solo se crea o se destruye en compactación).
4. La Memtable activa se vacía y se crea un nuevo archivo WAL limpio.

### Tu objetivo en esta etapa

Implementar el volcado secuencial de la Memtable a un archivo SSTable inmutable para `op: "sstable-write"`.

#### Formato de Entrada

```json
{
  "op": "sstable-write",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "sstable-write",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "sstable-write"` y `fixture`.
2. **Recorre la memtable ordenada**: Escribe los pares clave-valor secuencialmente en el archivo SSTable.
3. **Sella el archivo**: Cierra el archivo y asegúrate de que no se modifique.
4. **Emite la salida**: Escribe `{"capability":"sstable-write","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Vuelca entradas ordenadas a archivos SSTable inmutables.
- ✅ Serializa longitudes y contenidos en formato binario consistente.
