## Cuerpo y errores

Lee Content-Length exactamente y genera respuestas 400, 404 y 405 bien formadas. Conserva el comportamiento aceptado en etapas anteriores.

### Contrato observable

El arnés recibe en JSON bytes de una petición HTTP y devuelve el resultado parseado o los bytes de respuesta. Así se prueba el protocolo sin abrir puertos.

```json
{
  "op": "split-body",
  "raw": "POST / HTTP/1.1\r\nContent-Length: 4\r\n\r\ntestNEXT"
}
```

produce exactamente:

```json
{ "body": "test", "remaining": "NEXT" }
```

La respuesta JSON es compacta y termina con salto de línea. Si la solicitud del arnés es inválida, deja stdout vacío, incluye `error` en stderr y termina con código distinto de cero.

### Implementación

Mantén separados el framing, el parser HTTP, el enrutado y el transporte. Cuenta bytes, no caracteres, para Content-Length; conserva CRLF donde el protocolo lo exige y aplica límites a línea, cabeceras, cuerpo y tiempo. Los fixtures sustituyen el socket, no la lógica HTTP.

Añade casos manuales con lecturas parciales, cabeceras repetidas, cuerpos incompletos y targets maliciosos. Evita que un error de un cliente contamine el estado de otro.

### Criterios de aceptación

- El caso representativo produce la salida exacta.
- Las entradas incompletas fallan sin bloquearse.
- El resultado no depende del orden de mapas del lenguaje.
