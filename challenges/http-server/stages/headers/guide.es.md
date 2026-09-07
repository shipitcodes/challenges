## Cabeceras

Normaliza nombres sin alterar valores, combina repetibles y rechaza líneas inválidas. Conserva el comportamiento aceptado en etapas anteriores.

### Contrato observable

El arnés recibe en JSON bytes de una petición HTTP y devuelve el resultado parseado o los bytes de respuesta. Así se prueba el protocolo sin abrir puertos.

```json
{
  "op": "parse-headers",
  "raw": "Host: example.test\r\nX-Tag: a\r\nX-Tag: b\r\n"
}
```

produce exactamente:

```json
{ "headers": { "host": ["example.test"], "x-tag": ["a", "b"] } }
```

La respuesta JSON es compacta y termina con salto de línea. Si la solicitud del arnés es inválida, deja stdout vacío, incluye `error` en stderr y termina con código distinto de cero.

### Implementación

Mantén separados el framing, el parser HTTP, el enrutado y el transporte. Cuenta bytes, no caracteres, para Content-Length; conserva CRLF donde el protocolo lo exige y aplica límites a línea, cabeceras, cuerpo y tiempo. Los fixtures sustituyen el socket, no la lógica HTTP.

Añade casos manuales con lecturas parciales, cabeceras repetidas, cuerpos incompletos y targets maliciosos. Evita que un error de un cliente contamine el estado de otro.

### Criterios de aceptación

- El caso representativo produce la salida exacta.
- Las entradas incompletas fallan sin bloquearse.
- El resultado no depende del orden de mapas del lenguaje.
