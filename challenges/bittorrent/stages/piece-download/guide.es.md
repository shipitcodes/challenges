## Descarga de una pieza

Planifica bloques, asocia respuestas con offsets y verifica SHA-1 antes de aceptar la pieza. La implementación es acumulativa y debe conservar las operaciones previas.

### Contrato observable

El arnés recibe JSON y representa datos binarios como hexadecimal. Las respuestas de tracker y peer se suministran como fixtures para evitar red externa y aleatoriedad.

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

produce exactamente:

```json
{ "hex": "616263646566", "verified": true }
```

Emite JSON compacto y un salto final. Las solicitudes inválidas dejan stdout vacío, incluyen `error` en stderr y terminan con código distinto de cero.

### Implementación

Conserva los datos binarios como bytes: no conviertas hashes, peer IDs o piezas a texto salvo donde el protocolo lo indique. Separa framing, estado del peer, planificación e integridad. Verifica longitudes y hashes antes de publicar una pieza como completa.

Recorre el fixture por offsets y prueba fragmentación, mensajes duplicados, timeouts y peers que anuncian datos inconsistentes. Las pruebas no usan Internet; conecta la misma lógica a sockets reales fuera del arnés.

### Criterios de aceptación

- El caso representativo produce la salida exacta.
- Ningún dato no verificado llega al fichero final.
- La planificación es determinista con la misma entrada.
