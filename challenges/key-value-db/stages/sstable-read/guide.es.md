## Leer SSTables y Validación de Integridad (Offsets y Checksums)

Para leer un valor desde una SSTable sin tener que escanear todo el archivo de principio a fin, el lector utiliza desplazamientos de bytes (_offsets_) y valida sumas de verificación (_checksums_) para garantizar que ningún bloque esté dañado.

### Modelo mental: Búsqueda con validación de bloque

1. A partir de la posición o índice del bloque:
   - Se lee el bloque de datos correspondiente.
   - Se calcula el CRC32 de los bytes leídos y se compara con el checksum almacenado.
   - Si el checksum falla, se rechaza la lectura por corrupción de datos.
2. Dentro del bloque verificado, se busca la clave solicitada y se extrae su valor.

### Tu objetivo en esta etapa

Implementar la lectura de claves desde archivos SSTable validando offsets y checksums para `op: "sstable-read"`.

#### Formato de Entrada

```json
{
  "op": "sstable-read",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "sstable-read",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "sstable-read"` y `fixture`.
2. **Abre el archivo SSTable**:
   - Lee el bloque mediante su offset.
   - Verifica el checksum CRC32.
   - Localiza la clave deseada y extrae su valor.
3. **Emite la salida**: Escribe `{"capability":"sstable-read","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Lee pares clave-valor usando offsets exactos.
- ✅ Valida la integridad de bloques con sumas de comprobación.
