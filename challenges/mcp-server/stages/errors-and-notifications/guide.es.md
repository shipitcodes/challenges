## Gestión de Errores Estándar y Notificaciones (Sin Respuesta)

Un servidor MCP robusto debe manejar errores sintácticos y semánticos conforme a la especificación JSON-RPC 2.0, y debe procesar **notificaciones** (mensajes que no incluyen el campo `id`) sin emitir ninguna respuesta por stdout.

### Modelo mental: Códigos de error y comportamiento de notificaciones

1. **Error de Parseo (`-32700`)**: Si la línea recibida no es un JSON válido:
   - Respuesta: `{"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": "Parse error"}}`.
2. **Método no encontrado (`-32601`)**: Si el método solicitado no existe:
   - Respuesta: `{"jsonrpc": "2.0", "id": <id>, "error": {"code": -32601, "message": "Method not found"}}`.
3. **Error de validación de herramienta**: Si se invoca una herramienta con argumentos inválidos (ej. falta `b` en `add`):
   - Respuesta: `{"jsonrpc": "2.0", "id": <id>, "result": {"content": [{"type": "text", "text": "Invalid arguments for add"}], "isError": true}}`.
4. **Notificaciones**: Si el mensaje recibido no tiene la clave `id` (como `{"jsonrpc": "2.0", "method": "notifications/initialized"}`):
   - El servidor actualiza su estado interno pero **no escribe nada** en stdout.

### Tu objetivo en esta etapa

Manejar errores de sintaxis JSON, métodos desconocidos, argumentos inválidos de herramientas y procesar notificaciones silenciosamente.

#### Formato de Entrada (Error de parseo)

```
not-json
```

#### Formato de Salida

```json
{
  "jsonrpc": "2.0",
  "id": null,
  "error": { "code": -32700, "message": "Parse error" }
}
```

#### Formato de Entrada (Método desconocido)

```json
{ "jsonrpc": "2.0", "id": 8, "method": "unknown" }
```

#### Formato de Salida

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "error": { "code": -32601, "message": "Method not found" }
}
```

### Qué debes hacer paso a paso

1. **Envuelve el parseo de JSON en un bloque try/catch**:
   - Si falla el parseo: responde con `code: -32700`, `message: "Parse error"`, `id: null`.
2. **Detecta si es notificación**:
   - Si `req.id === undefined` o `req.id === null`: procesa internamente y **no emitas ninguna respuesta**.
3. **Valida el método**:
   - Si el método no coincide con ninguno soportado: responde con `code: -32601`, `message: "Method not found"`.
4. **Valida argumentos en `tools/call`**:
   - Para `add`: si `typeof a !== "number"` o `typeof b !== "number"`, responde con `{"content": [{"type": "text", "text": "Invalid arguments for add"}], "isError": true}`.

### Criterios de aceptación

- ✅ Emite error -32700 con `id: null` ante líneas que no son JSON.
- ✅ Emite error -32601 ante métodos desconocidos.
- ✅ Emite respuesta con `isError: true` ante argumentos incompletos de herramientas.
- ✅ No emite ninguna salida para notificaciones sin ID.
