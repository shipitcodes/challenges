## Listas: LPUSH, RPUSH y LRANGE

Las listas en Redis son colecciones ordenadas de cadenas implementadas típicamente como listas doblemente enlazadas, optimizadas para inserción rápida en los extremos.

### Modelo mental: Operaciones por los extremos e índices negativos

- **LPUSH <clave> <v1> <v2>...**: Inserta los elementos por la **izquierda** (al frente de la lista) uno por uno. Devuelve la nueva longitud de la lista como entero RESP (`:N\r\n`).
- **RPUSH <clave> <v1> <v2>...**: Inserta los elementos por la **derecha** (al final de la lista). Devuelve la nueva longitud (`:N\r\n`).
- **LRANGE <clave> <inicio> <fin>**: Devuelve los elementos en el rango indicado como un array RESP (`*N\r\n...`).
  - Los índices pueden ser **negativos**: `-1` representa el último elemento, `-2` el penúltimo, etc.
  - Si el rango supera los límites de la lista, se ajusta automáticamente sin dar error.

### Tu objetivo en esta etapa

Incorporar el soporte para estructuras de tipo lista con `LPUSH`, `RPUSH` y `LRANGE`.

#### Formato de Entrada

```json
{
  "op": "execute",
  "commands": [
    ["RPUSH", "q", "a", "b"],
    ["LPUSH", "q", "z"],
    ["LRANGE", "q", "0", "-1"]
  ]
}
```

#### Formato de Salida

```json
{
  "replies": [":2\r\n", ":3\r\n", "*3\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n"]
}
```

### Qué debes hacer paso a paso

1. **Representación de listas**: Almacena las listas como arreglos nativos.
2. **LPUSH / RPUSH**:
   - Si la clave no existe, inicializa una lista vacía.
   - Si la clave existe pero es de tipo string, emite el error `WRONGTYPE`.
   - Para `RPUSH`: agrega cada valor al final de la lista (`.push(val)`).
   - Para `LPUSH`: inserta cada valor al frente de la lista (`.unshift(val)`).
   - Devuelve la longitud resultante en formato entero: `":" + list.length + "\r\n"`.
3. **LRANGE**:
   - Parsea los argumentos de inicio y fin como enteros.
   - Normaliza índices negativos (ej. si `inicio < 0`, `inicio = list.length + inicio`).
   - Extrae el subarreglo de elementos.
   - Serializa los elementos resultantes como un array RESP (`*N\r\n...`), donde cada elemento es un bulk string (`$len\r\nvalor\r\n`).
4. **Emite la salida**: Escribe el objeto `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ `LPUSH` y `RPUSH` insertan en el extremo correspondiente y devuelven la longitud de la lista.
- ✅ `LRANGE` soporta índices positivos, negativos y rangos que exceden la longitud.
- ✅ Devuelve `WRONGTYPE` si se aplican a claves de tipo diferente.
