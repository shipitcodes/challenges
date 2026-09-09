## Transacciones Atómicas: MULTI y EXEC

Redis ofrece transacciones atómicas mediante los comandos `MULTI` y `EXEC`. Todos los comandos emitidos entre `MULTI` y `EXEC` se encolan sin ejecutarse inmediatamente, y se ejecutan todos juntos de forma secuencial y sin interrupciones al invocar `EXEC`.

### Modelo mental: Encolado y ejecución atómica

1. **MULTI**: Activa el modo transaccional del cliente. Responde `+OK\r\n`.
2. **Durante la transacción**: Cualquier comando ordinario (ej. `SET`, `GET`, `DEL`) no se ejecuta inmediatamente; se almacena en una cola interna y el servidor responde con la confirmación `+QUEUED\r\n`.
3. **EXEC**: Ejecuta todos los comandos encolados en orden y devuelve sus respuestas empaquetadas en un único Array RESP (`*N\r\n...`). Si no había comandos encolados, devuelve un array vacío (`*0\r\n`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "transaction"`, un estado inicial `initial` y una lista de comandos. Gestionar el estado transaccional y generar las respuestas correspondientes.

#### Formato de Entrada

```json
{
  "op": "transaction",
  "initial": { "x": "0" },
  "commands": [["MULTI"], ["SET", "x", "1"], ["GET", "x"], ["EXEC"]]
}
```

#### Formato de Salida

```json
{
  "replies": [
    "+OK\r\n",
    "+QUEUED\r\n",
    "+QUEUED\r\n",
    "*2\r\n+OK\r\n$1\r\n1\r\n"
  ]
}
```

### Qué debes hacer paso a paso

1. **Carga el estado inicial**: Puebla el almacén con las entradas de `initial`.
2. **Mantén una bandera transaccional y una cola**:
   - `inTransaction = false`
   - `queue = []`
3. **Procesa comandos**:
   - **MULTI**: Activa `inTransaction = true`, limpia `queue` y responde `"+OK\r\n"`.
   - **EXEC**:
     - Si `inTransaction` es true:
       - Ejecuta cada comando de `queue` sobre el almacén y recopila sus respuestas RESP.
       - Desactiva el modo transaccional (`inTransaction = false`).
       - Empaqueta todas las respuestas en un único array RESP: `"*" + queue.length + "\r\n" + respuestas.join("")`.
   - **Cualquier otro comando**:
     - Si `inTransaction` es true: encola el comando en `queue` y responde `"+QUEUED\r\n"`.
     - Si `inTransaction` es false: ejecútalo normalmente.
4. **Emite la salida**: Escribe el objeto `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ `MULTI` inicia el bloque transaccional devolviendo `+OK\r\n`.
- ✅ Los comandos encolados devuelven `+QUEUED\r\n` sin mutar el almacén prematuramente.
- ✅ `EXEC` ejecuta los comandos en orden y devuelve un RESP Array con los resultados.
