## Decodificación de Enteros de Longitud Variable (Varints)

Para economizar espacio en disco, SQLite codifica números enteros como **varints** que ocupan entre 1 y 9 bytes.

### Modelo mental: Algoritmo de decodificación de Varint

1. **Bytes 1 a 8**:
   - El bit más significativo (`0x80`) es la bandera de continuación:
     - Si es `1`: indica que el número continúa en el siguiente byte.
     - Si es `0`: es el último byte del varint.
   - Los 7 bits inferiores contienen datos.
2. **Byte 9 (opcional)**:
   - Si se llega al noveno byte, este byte usa **todos sus 8 bits** para datos (no tiene bit de continuación).
3. **Reconstrucción**:
   - Se desplaza el acumulador 7 bits a la izquierda por cada byte intermedio y se agregan los nuevos bits de datos.

### Tu objetivo en esta etapa

Implementar el decodificador de varints de 1 a 9 bytes para `op: "varints"`.

#### Formato de Entrada

```json
{
  "op": "varints",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "varints",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "varints"` y `fixture`.
2. **Implementa `readVarint(buffer, offset)`**:
   - Itera consumiendo bytes.
   - Para los primeros 8 bytes: acumula los 7 bits de menor peso mientras el bit 7 esté en 1.
   - Para el 9º byte: acumula los 8 bits completos.
   - Devuelve el valor numérico de 64 bits y la cantidad de bytes consumidos.
3. **Emite la salida**: Escribe `{"capability":"varints","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Decodifica varints de 1 a 9 bytes según la especificación de SQLite.
- ✅ Retorna el valor entero y los bytes consumidos.
