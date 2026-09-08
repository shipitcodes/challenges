# Un mensaje por línea

Tu servidor es un proceso persistente. Lee stdin línea por línea, interpreta cada línea no vacía como un objeto JSON y escribe exactamente una respuesta compacta por petición.

En esta etapa acepta `{"jsonrpc":"2.0","id":1,"method":"ping"}` y responde `{"jsonrpc":"2.0","id":1,"result":{}}`. Conserva el `id` sin convertir números en texto. No escribas diagnósticos en stdout.

Mantén separados el transporte, el despacho por `method` y la construcción de respuestas. Más adelante reutilizarás los tres.

## Criterios de aceptación

- Procesas todos los mensajes hasta EOF.
- `ping` devuelve un resultado vacío.
- La respuesta termina con un salto de línea y no contiene espacios adicionales.
