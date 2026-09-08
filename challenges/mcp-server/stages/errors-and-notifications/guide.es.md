# Tres clases de fallo

Completa el servidor sin terminar el proceso por un mensaje defectuoso.

- JSON ilegible: error `-32700`, id `null` y mensaje `Parse error`.
- Método desconocido con id: error `-32601` y mensaje `Method not found`.
- Herramienta conocida con argumentos inválidos: resultado MCP con un bloque de texto e `isError:true`.

Una notificación carece de `id`. Reconoce `notifications/initialized`, actualiza estado interno si lo necesitas y no escribas respuesta. Después continúa procesando mensajes.

## Criterios de aceptación

- Un error no impide procesar la siguiente línea.
- Los errores de protocolo conservan el id cuando existe.
- Las notificaciones no generan bytes en stdout.
