## Decodificación Bencode: Escalares (Enteros y Cadenas)

BitTorrent utiliza el formato de serialización **Bencode** para estructurar archivos `.torrent` y mensajes del protocolo. En esta primera etapa implementarás el analizador para los dos tipos de datos escalares fundamentales: números enteros y cadenas de bytes.

### Modelo mental: La sintaxis de Bencode para escalares

- **Enteros (`i<número>e`)**: Comienzan con la letra `i`, contienen los dígitos del número en base 10 (con posible signo menos `-`), y terminan con la letra `e`.
  - Ejemplo: `"i42e"` -> `42`
  - Ejemplo: `"i-42e"` -> `-42`
- **Cadenas de texto (`<longitud>:<contenido>`)**: Comienzan con el número de caracteres en base 10, seguido de dos puntos `:` y exactamente esa cantidad de caracteres.
  - Ejemplo: `"4:spam"` -> `"spam"`

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "bdecode"` y la cadena codificada `data`. Decodificar el valor escalar nativo y reportar cuántos caracteres se consumieron en el campo `consumed`.

#### Formato de Entrada

```json
{
  "op": "bdecode",
  "data": "i-42e"
}
```

#### Formato de Salida

```json
{
  "value": -42,
  "consumed": 5
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Parsea el JSON. Si `op !== "bdecode"` o `data` no es una cadena, emite `error` en stderr y sal con código 1.
2. **Si el primer carácter es `'i'` (Entero)**:
   - Busca el carácter `'e'` de cierre. Si no existe, la sintaxis está incompleta: sal con código 1 y `error` en stderr.
   - Extrae el texto entre `'i'` y `'e'`.
   - Conviértelo a entero numérico.
   - `consumed` es la longitud total desde `'i'` hasta `'e'` (ambos incluidos).
3. **Si el primer carácter es un dígito `'0'-'9'` (Cadena)**:
   - Lee los dígitos hasta encontrar los dos puntos `':'`.
   - Parsea los dígitos como la longitud $L$.
   - Extrae los siguientes $L$ caracteres posteriores a los dos puntos.
   - Si no hay suficientes caracteres restantes en `data`, falla con código 1.
   - `consumed` es el número de dígitos de longitud + 1 (por el `:`) + $L$.
4. **Emite la salida**: Escribe `{"value": value, "consumed": consumed}` en stdout.

### Criterios de aceptación

- ✅ Decodifica enteros positivos, negativos y cero.
- ✅ Decodifica cadenas de cualquier longitud respetando el prefijo `<longitud>:`.
- ✅ Reporta el valor exacto de caracteres consumidos.
