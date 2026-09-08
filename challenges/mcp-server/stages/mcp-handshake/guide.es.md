# El handshake

`initialize` es la primera petición MCP. Para este proyecto soporta exclusivamente la revisión `2025-06-18` y anuncia `tools` y `resources` como objetos de capacidad vacíos.

La respuesta debe conservar el id e incluir, en este orden, `protocolVersion`, `capabilities` y `serverInfo`. Usa el nombre `shipcode-mcp` y la versión `1.0.0`. El orden importa porque stdout es un contrato byte a byte.

El cliente puede enviar después la notificación `notifications/initialized`. Una notificación no tiene `id` y nunca produce respuesta; implementarás su validación completa en la última etapa.

## Criterios de aceptación

- `initialize` devuelve la revisión y capacidades exactas.
- `ping` continúa funcionando.
- Cada petición se atiende de manera independiente.
