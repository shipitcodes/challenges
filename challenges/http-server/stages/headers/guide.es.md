## Cabeceras HTTP (Header Parsing)

Las cabeceras proporcionan metadatos cruciales sobre la petición: qué formato acepta el cliente, qué cookies envía o qué tamaño tiene el cuerpo. En esta etapa construirás el analizador de cabeceras respetando las reglas de normalización del estándar.

### Modelo mental: Normalización y claves duplicadas

Cada línea de cabecera sigue el formato `Nombre: Valor\r\n`.
El protocolo impone dos reglas esenciales:

1. **Los nombres de cabecera no distinguen mayúsculas de minúsculas**: `Host`, `HOST` y `host` representan la misma cabecera. Por convención, deben normalizarse a **minúsculas** (`"host"`).
2. **Las cabeceras pueden repetirse**: Si una cabecera aparece varias veces (como `Set-Cookie` o `X-Tag`), sus valores deben acumularse en una **lista ordenada**.
3. **Sintaxis estricta**: No puede haber espacios antes de los dos puntos (`Bad-Name : valor` es inválido).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"parse-headers"` y una cadena `raw` con las líneas de cabecera, devolviendo un mapa donde cada clave está en minúsculas y sus valores son un arreglo de cadenas.

#### Formato de Entrada

```json
{
  "op": "parse-headers",
  "raw": "Host: example.test\r\nX-Tag: a\r\nX-Tag: b\r\n"
}
```

#### Formato de Salida

```json
{
  "headers": {
    "host": ["example.test"],
    "x-tag": ["a", "b"]
  }
}
```

### Qué debes hacer paso a paso

1. **Lectura y caso vacío**: Si `raw` es una cadena vacía `""`, devuelve inmediatamente `{"headers": {}}`.
2. **Separación de líneas**: Divide `raw` por `"\r\n"`. Ignora elementos vacíos al final resultantes del último salto de línea.
3. **Para cada línea de cabecera**:
   - Verifica que contenga el carácter dos puntos `:`. Si no lo tiene, es inválida: escribe `error` en stderr y sal con código 1.
   - Encuentra la posición del **primer** `:`.
   - Extrae el nombre (antes de los dos puntos):
     - Verifica que no termine en espacio (por ejemplo, `"Host : valor"` debe fallar).
     - Si el nombre está vacío, falla con código 1.
     - Conviértelo a minúsculas: `name = name.toLowerCase()`.
   - Extrae el valor (después de los dos puntos):
     - Elimina espacios en blanco iniciales y finales (`trim()`).
   - Agrega el valor a la lista correspondiente en el objeto resultante: si la clave ya existe, haz `.push(value)`; si no existe, crea un nuevo arreglo con `[value]`.
4. **Emite la salida**: Escribe `{"headers": {...}}` en stdout.

### Criterios de aceptación

- ✅ Normaliza todos los nombres a minúsculas.
- ✅ Elimina espacios en blanco sobrantes alrededor de los valores.
- ✅ Acumula múltiples valores para la misma cabecera en una lista en orden de aparición.
- ✅ Rechaza cabeceras sin dos puntos o con espacios antes de los dos puntos con código 1 y `error` en stderr.
