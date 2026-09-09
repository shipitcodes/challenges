## Metadatos del Torrent y Disposición de Piezas (Piece Layout)

Un archivo torrent divide el archivo completo en piezas de tamaño uniforme (`pieceLength`). La última pieza suele ser más pequeña si el tamaño del archivo no es múltiplo exacto de `pieceLength`. Cada pieza se valida con un hash SHA-1 de 20 bytes (40 caracteres hex).

### Modelo mental: División de piezas y concatenación de hashes

- Si el archivo mide 10 bytes y `pieceLength = 4`:
  - Pieza 0: 4 bytes
  - Pieza 1: 4 bytes
  - Pieza 2: 2 bytes (última pieza con el remanente)
  - Lista de longitudes: `[4, 4, 2]`.
- El campo `piecesHex` contiene los hashes SHA-1 concatenados, donde cada hash mide exactamente **40 caracteres hexadecimales** (20 bytes).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "piece-layout"`, la longitud total `length`, el tamaño de pieza `pieceLength` y la cadena de hashes `piecesHex`. Devolver las longitudes de cada pieza y la lista de hashes SHA-1 individuales.

#### Formato de Entrada

```json
{
  "op": "piece-layout",
  "length": 10,
  "pieceLength": 4,
  "piecesHex": "000000000000000000000000000000000000000011111111111111111111111111111111111111112222222222222222222222222222222222222222"
}
```

#### Formato de Salida

```json
{
  "pieceLengths": [4, 4, 2],
  "pieceHashes": [
    "0000000000000000000000000000000000000000",
    "1111111111111111111111111111111111111111",
    "2222222222222222222222222222222222222222"
  ]
}
```

### Qué debes hacer paso a paso

1. **Calcula las longitudes de las piezas**:
   - Calcula cuántas piezas completas hay y cuánto mide la última pieza:
     - Resta `pieceLength` sucesivamente de `length` hasta agotar los bytes.
     - Cada pieza estándar mide `pieceLength`; la última mide `length % pieceLength` (o `pieceLength` si es múltiplo exacto).
2. **Divide `piecesHex` en bloques de 40 caracteres**:
   - Cada hash SHA-1 mide exactamente 40 caracteres hex (20 bytes).
   - Corta `piecesHex` en trozos de 40 caracteres y agrégalos a `pieceHashes`.
3. **Emite la salida**: Escribe `{"pieceLengths": [...], "pieceHashes": [...]}` en stdout.

### Criterios de aceptación

- ✅ Calcula la longitud exacta de todas las piezas, incluyendo la última.
- ✅ Divide `piecesHex` en bloques de 40 caracteres hexadecimales.
