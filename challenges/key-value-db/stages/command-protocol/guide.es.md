## Protocolo de Comandos por Entrada Estándar (CLI / JSON)

Para interactuar con la base de datos de manera uniforme, se establece una interfaz de comandos sobre `stdin` y `stdout` que procesa operaciones secuenciales y reporta respuestas estructuradas.

### Modelo mental: Enrutamiento y validación de operaciones

- Cada solicitud recibida por stdin se deserializa como JSON.
- Se valida la existencia del campo `op` y sus parámetros requeridos.
- Si la operación es soportada, se ejecuta sobre el motor y se emite la respuesta correspondiente con salto de línea.
- Si el mensaje no es JSON válido o la operación no existe, se rechaza inmediatamente con un mensaje en `stderr` y salida de error.

### Tu objetivo en esta etapa

Implementar el adaptador de protocolo de comandos para `op: "command-protocol"`.

#### Formato de Entrada

```json
{
  "op": "command-protocol",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "command-protocol",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "command-protocol"` y `fixture`.
2. **Despacha comandos**: Enruta comandos reconocidos al módulo correspondiente.
3. **Manejo de errores**: Si un comando es desconocido o tiene argumentos incompletos, escribe en stderr y sal con código 1.
4. **Emite la salida**: Escribe `{"capability":"command-protocol","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Procesa solicitudes JSON sobre stdin.
- ✅ Emite respuestas JSON deterministas con salto de línea.
