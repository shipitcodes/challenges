## Ensamblaje y Verificación de Integridad de Piezas (SHA-1)

Las piezas no se descargan de golpe: se solicitan en bloques más pequeños (típicamente de 16 KB) indicando el desplazamiento (_offset_). En esta etapa ensamblarás los bloques en el orden correcto y verificarás su hash SHA-1.

### Modelo mental: Ensamblaje de bloques por offset

Cada bloque se entrega como `[offset, blockHex]`:

1. Se crea un buffer de `length` bytes.
2. Cada bloque se escribe en su posición `offset` correspondiente.
3. Se calcula el hash SHA-1 del buffer completo.
4. Se compara el hash resultante con el hash esperado (`sha1`). Si coinciden, `verified = true`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "assemble-piece"`, la longitud esperada `length`, los bloques `blocks` y el hash esperado `sha1`. Reconstruir la pieza en hexadecimal y certificar su validez.

#### Formato de Entrada

```json
{
  "op": "assemble-piece",
  "length": 6,
  "blocks": [
    [3, "646566"],
    [0, "616263"]
  ],
  "sha1": "1f8ac10f23c5b5bc1167bda84b833e5c057a77d2"
}
```

#### Formato de Salida

```json
{
  "hex": "616263646566",
  "verified": true
}
```

### Qué debes hacer paso a paso

1. **Crea el buffer de la pieza**: Inicializa un buffer de tamaño `length` bytes.
2. **Escribe cada bloque**:
   - Para cada `[offset, blockHex]` en `blocks`:
     - Convierte `blockHex` a bytes.
     - Escribe los bytes a partir de la posición `offset` en el buffer.
3. **Verifica integridad con SHA-1**:
   - Calcula el hash SHA-1 de los bytes ensamblados en formato hex minúsculo.
   - Comprueba si coincide exactamente con el `sha1` proporcionado (`verified = (computedHash === sha1)`).
4. **Emite la salida**: Escribe `{"hex": "<pieza_en_hex>", "verified": verified}` en stdout.

### Criterios de aceptación

- ✅ Ensambla bloques desordenados en su posición exacta por offset.
- ✅ Calcula el hash SHA-1 de la pieza completa y valida la integridad.
