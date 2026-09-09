## Despacho de comandos básicos: PING y ECHO

En esta etapa construirás el motor de despacho de comandos de Redis y responderás a las dos operaciones de diagnóstico más comunes: `PING` y `ECHO`.

### Modelo mental: Despacho y serialización de respuestas

Los comandos Redis no distinguen mayúsculas de minúsculas (`"PING"`, `"ping"` o `"Ping"` son idénticos).

- **PING**: Si se llama sin argumentos, responde con la cadena simple `+PONG\r\n`. Si recibe un argumento adicional (ej. `PING mensaje`), responde devolviendo ese mensaje como bulk string.
- **ECHO <mensaje>**: Devuelve el mensaje como una cadena segura (bulk string): `$<longitud>\r\n<mensaje>\r\n`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "execute"` y una lista de comandos `commands`. Ejecutar cada comando secuencialmente y devolver una lista `replies` con la serialización RESP exacta de cada respuesta.

#### Formato de Entrada

```json
{
  "op": "execute",
  "commands": [["PING"], ["ECHO", "hola"]]
}
```

#### Formato de Salida

```json
{
  "replies": ["+PONG\r\n", "$4\r\nhola\r\n"]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica que `op === "execute"` y que `commands` sea un arreglo de arreglos de cadenas.
2. **Para cada comando en `commands`**:
   - Toma el primer elemento y normalízalo a mayúsculas: `name = cmd[0].toUpperCase()`.
   - **Si es `PING`**:
     - Si no hay argumentos: genera `"+PONG\r\n"`.
     - Si hay un argumento `arg`: genera `"$" + arg.length + "\r\n" + arg + "\r\n"`.
   - **Si es `ECHO`**:
     - Toma el argumento `cmd[1]`.
     - Genera la respuesta en formato bulk string: `"$" + cmd[1].length + "\r\n" + cmd[1] + "\r\n"`.
   - Agrega la respuesta a la lista `replies`.
3. **Emite la salida**: Escribe el objeto `{"replies": [...]}` como JSON compacto en stdout.

### Criterios de aceptación

- ✅ `PING` devuelve `+PONG\r\n`.
- ✅ `ECHO` devuelve el texto en formato RESP Bulk String.
- ✅ Los nombres de comando son insensibles a mayúsculas/minúsculas.
- ✅ Respuestas inválidas o desconocidas emiten `error` en stderr y terminan con código 1.
