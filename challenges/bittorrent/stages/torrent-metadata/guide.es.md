## Metadatos e infohash

Extrae announce, longitud de piezas y hashes, y calcula SHA-1 sobre los bytes exactos de info. La implementación es acumulativa y debe conservar las operaciones previas.

### Contrato observable

El arnés recibe JSON y representa datos binarios como hexadecimal. Las respuestas de tracker y peer se suministran como fixtures para evitar red externa y aleatoriedad.

```json
{
  "op": "piece-layout",
  "length": 10,
  "pieceLength": 4,
  "piecesHex": "000000000000000000000000000000000000000011111111111111111111111111111111111111112222222222222222222222222222222222222222"
}
```

produce exactamente:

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

Emite JSON compacto y un salto final. Las solicitudes inválidas dejan stdout vacío, incluyen `error` en stderr y terminan con código distinto de cero.

### Implementación

Conserva los datos binarios como bytes: no conviertas hashes, peer IDs o piezas a texto salvo donde el protocolo lo indique. Separa framing, estado del peer, planificación e integridad. Verifica longitudes y hashes antes de publicar una pieza como completa.

Recorre el fixture por offsets y prueba fragmentación, mensajes duplicados, timeouts y peers que anuncian datos inconsistentes. Las pruebas no usan Internet; conecta la misma lógica a sockets reales fuera del arnés.

### Criterios de aceptación

- El caso representativo produce la salida exacta.
- Ningún dato no verificado llega al fichero final.
- La planificación es determinista con la misma entrada.
