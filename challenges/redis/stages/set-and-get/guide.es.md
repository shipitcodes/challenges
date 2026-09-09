## Almacenamiento Clave-Valor: SET y GET

La funcionalidad insignia de Redis es almacenar y recuperar cadenas mediante claves asociativas en memoria. En esta etapa implementarás un almacén persistente durante la sesión para `SET` y `GET`.

### Modelo mental: El diccionario de datos

Redis mantiene internamente un diccionario o mapa hash donde las claves son cadenas:

- **SET <clave> <valor>**: Guarda o sobrescribe el valor asociado a la clave. Responde siempre con la cadena simple de confirmación `+OK\r\n`.
- **GET <clave>**:
  - Si la clave existe en el almacén: devuelve su valor como bulk string: `$<len>\r\n<valor>\r\n`.
  - Si la clave no existe: devuelve el valor nulo de RESP: `$-1\r\n`.

### Tu objetivo en esta etapa

Procesar una secuencia de comandos `commands` que incluya operaciones `SET` y `GET`, manteniendo el estado mutable del diccionario a lo largo de toda la lista.

#### Formato de Entrada

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "1"],
    ["GET", "a"],
    ["GET", "b"]
  ]
}
```

#### Formato de Salida

```json
{
  "replies": ["+OK\r\n", "$1\r\n1\r\n", "$-1\r\n"]
}
```

### Qué debes hacer paso a paso

1. **Crea la estructura de almacenamiento**: Inicializa un mapa hash o diccionario en memoria (`store = {}`).
2. **Itera sobre cada comando**:
   - Normaliza el nombre del comando a mayúsculas.
   - **SET key value**: Guarda `store[key] = value`. Retorna `"+OK\r\n"`.
   - **GET key**:
     - Si `key` existe en `store`: calcula la longitud del valor y retorna `"$" + val.length + "\r\n" + val + "\r\n"`.
     - Si `key` no existe: retorna la cadena especial nula `"$-1\r\n"`.
3. **Conserva compatibilidad**: Sigue admitiendo comandos anteriores (`PING`, `ECHO`).
4. **Emite la salida**: Imprime `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ `SET` almacena la clave y responde con `+OK\r\n`.
- ✅ `GET` recupera el valor exacto si existe, o `$-1\r\n` si no existe.
- ✅ Sobrescribir una clave existente actualiza el valor correctamente.
