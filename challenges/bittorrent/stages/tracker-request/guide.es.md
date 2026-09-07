## Solicitud al tracker

Construye parámetros percent-encoded sin alterar bytes del infohash ni peer id. La implementación es acumulativa y debe conservar las operaciones previas.

### Contrato observable

El arnés recibe JSON y representa datos binarios como hexadecimal. Las respuestas de tracker y peer se suministran como fixtures para evitar red externa y aleatoriedad.

```json
{
  "op": "tracker-url",
  "base": "http://tracker/announce",
  "infoHashHex": "000102",
  "peerId": "-SC0001-abcdefghijkl",
  "port": 6881,
  "left": 4
}
```

produce exactamente:

```json
{
  "url": "http://tracker/announce?info_hash=%00%01%02&peer_id=-SC0001-abcdefghijkl&port=6881&uploaded=0&downloaded=0&left=4&compact=1"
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
