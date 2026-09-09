## Estado de Piezas: Mensaje Bitfield

Para saber qué piezas tiene descargadas un peer, este envía un mensaje de tipo **bitfield** donde cada bit representa una pieza (1 = disponible, 0 = ausente).

### Modelo mental: Orden de bits en un byte

En BitTorrent, el bit más significativo (MSB) representa el índice menor:

- Byte 0:
  - Bit 7: Pieza 0
  - Bit 6: Pieza 1
  - Bit 5: Pieza 2
  - ...
  - Bit 0: Pieza 7
- Byte 1:
  - Bit 7: Pieza 8, etc.
- Los bits de relleno al final del último byte que superen `pieceCount` deben **ignorarse**.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "bitfield"`, el total de piezas del torrent `pieceCount` y la cadena hexadecimal del bitfield `hex`. Devolver una lista ordenada con los índices de las piezas disponibles.

#### Formato de Entrada

```json
{
  "op": "bitfield",
  "pieceCount": 10,
  "hex": "a040"
}
```

#### Formato de Salida

```json
{
  "pieces": [0, 2, 9]
}
```

### Qué debes hacer paso a paso

1. **Parsea cada byte del bitfield**:
   - Itera por cada byte en `hex` (cada par de 2 caracteres).
   - Para cada byte, inspecciona los bits del 7 al 0:
     - El índice de pieza correspondiente es `pieceIndex = byteIndex * 8 + (7 - bit)`.
     - Si `pieceIndex >= pieceCount`: termina (bits sobrantes de relleno).
     - Si el bit está encendido (`(byteVal & (1 << bit)) !== 0`): agrega `pieceIndex` a `pieces`.
2. **Emite la salida**: Escribe `{"pieces": [...]}` en stdout.

### Criterios de aceptación

- ✅ Identifica las piezas activas siguiendo el orden de bits MSB a LSB.
- ✅ Ignora los bits de relleno más allá de `pieceCount`.
