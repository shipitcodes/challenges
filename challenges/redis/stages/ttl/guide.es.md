## Tiempo de Vida de Claves: EXPIRE y TTL

En Redis, las claves pueden tener una fecha de caducidad tras la cual desaparecen automáticamente. En esta etapa implementarás los comandos `EXPIRE` y `TTL` usando marcas de tiempo simuladas.

### Modelo mental: Marcas de tiempo y estados de TTL

Para hacer las pruebas completamente deterministas, la solicitud incluye un reloj virtual `nowMs` (milisegundos actuales).

- **EXPIRE <clave> <segundos>**: Asigna un tiempo de expiración a la clave: `expireAt = nowMs + segundos * 1000`. Si la clave existe, devuelve `:1\r\n`; si la clave no existe, devuelve `:0\r\n`.
- **TTL <clave>**: Consulta cuántos segundos le quedan de vida a la clave:
  - Si la clave no existe o ya caducó (`nowMs >= expireAt`): devuelve `:-2\r\n`.
  - Si la clave existe pero no tiene fecha de expiración: devuelve `:-1\r\n`.
  - Si tiene expiración activa: devuelve los segundos restantes como entero redondeado hacia arriba: `":" + ceil((expireAt - nowMs) / 1000) + "\r\n"`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "execute-at"`, la marca de tiempo `nowMs` y la lista de comandos. Aplicar las reglas de expiración y responder con las respuestas RESP correspondientes.

#### Formato de Entrada

```json
{
  "op": "execute-at",
  "nowMs": 1000,
  "commands": [
    ["SET", "a", "x"],
    ["EXPIRE", "a", "2"],
    ["TTL", "a"]
  ]
}
```

#### Formato de Salida

```json
{
  "replies": ["+OK\r\n", ":1\r\n", ":2\r\n"]
}
```

### Qué debes hacer paso a paso

1. **Asocia `expiresAt` a las claves**: Permite que cada clave tenga un campo opcional con su tiempo de caducidad en ms.
2. **Expiración perezosa al acceder**: Antes de ejecutar cualquier comando sobre una clave, revisa si tiene expiración y `nowMs >= expiresAt`. Si es así, elimínala del almacén antes de continuar.
3. **Implementa `EXPIRE`**:
   - Parsea los segundos como número.
   - Si la clave existe: calcula `expiresAt = nowMs + segundos * 1000` y responde `":1\r\n"`.
   - Si la clave no existe: responde `":0\r\n"`.
4. **Implementa `TTL`**:
   - Si la clave no existe (o caducó): retorna `":-2\r\n"`.
   - Si no tiene expiración: retorna `":-1\r\n"`.
   - Si tiene expiración vigente: retorna `":" + Math.ceil((expiresAt - nowMs) / 1000) + "\r\n"`.
5. **Emite la salida**: Escribe `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ `EXPIRE` fija el tiempo de expiración y devuelve 1 para claves existentes o 0 para claves faltantes.
- ✅ `TTL` devuelve los segundos restantes, -1 si no expira, o -2 si no existe.
