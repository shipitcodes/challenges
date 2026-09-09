## Inspección y Borrado: DEL y EXISTS

En esta etapa añadirás la capacidad de comprobar la existencia de múltiples claves y borrarlas de forma atómica e idempotente.

### Modelo mental: Conteo de claves afectadas

Tanto `DEL` como `EXISTS` pueden recibir una o más claves como argumentos y responden con un número entero de RESP (`:N\r\n`):

- **DEL k1 k2 k3...**: Elimina cada una de las claves especificadas que existan en el almacén. Devuelve el **número total de claves efectivamente eliminadas** (`:N\r\n`). Si ninguna clave existía, devuelve `:0\r\n`.
- **EXISTS k1 k2 k3...**: Cuenta cuántas de las claves indicadas existen actualmente en el almacén. Devuelve el conteo como entero (`:N\r\n`).

### Tu objetivo en esta etapa

Extender el ejecutor de comandos para soportar `DEL` y `EXISTS` con número variable de argumentos.

#### Formato de Entrada

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "1"],
    ["DEL", "a", "b"],
    ["EXISTS", "a", "b"]
  ]
}
```

#### Formato de Salida

```json
{
  "replies": ["+OK\r\n", ":1\r\n", ":0\r\n"]
}
```

### Qué debes hacer paso a paso

1. **Implementa `DEL`**:
   - Itera por todos los argumentos recibidos (`args = cmd.slice(1)`).
   - Para cada clave, verifica si existe en `store`: si existe, elimínala (`delete store[key]`) e incrementa un contador `deletedCount`.
   - Responde con el entero en formato RESP: `":" + deletedCount + "\r\n"`.
2. **Implementa `EXISTS`**:
   - Itera por los argumentos (`args = cmd.slice(1)`).
   - Incrementa un contador por cada clave presente en `store`.
   - Responde con `":" + existsCount + "\r\n"`.
3. **Mantiene compatibilidad**: `SET`, `GET`, `PING` y `ECHO` deben seguir funcionando.
4. **Emite la salida**: Escribe el objeto `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ `DEL` elimina claves y devuelve la cantidad exacta eliminada.
- ✅ `DEL` sobre claves inexistentes es idempotente y no produce errores.
- ✅ `EXISTS` cuenta claves existentes de manera determinista.
