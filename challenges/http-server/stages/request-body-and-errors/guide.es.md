## Cuerpo de la petición y validación de longitud (Content-Length)

Cuando un cliente envía datos (por ejemplo, en un POST o PUT), incluye la cabecera `Content-Length` para indicar el tamaño exacto del cuerpo. En esta etapa aprenderás a separar el cuerpo de la petición basándote estrictamente en esa longitud y a rechazar peticiones incompletas o corruptas.

### Modelo mental: Delimitación por bytes

El cuerpo de la petición comienza inmediatamente después del delimitador de cabeceras (`\r\n\r\n`).
La cabecera `Content-Length: N` indica que debes leer exactamente `N` bytes para el cuerpo. Cualquier dato que quede después de esos `N` bytes pertenece a la siguiente petición de la conexión.

```text
POST / HTTP/1.1
Content-Length: 4

testNEXT
                                        ├──┤└─── "NEXT" (remaining)
                                      cuerpo: "test" (4 bytes)
```

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"split-body"` y la cadena cruda `raw`. Tu programa debe extraer el valor de `Content-Length`, aislar los bytes del cuerpo en el campo `body` y colocar el resto en `remaining`.

#### Formato de Entrada

```json
{
  "op": "split-body",
  "raw": "POST / HTTP/1.1\r\nContent-Length: 4\r\n\r\ntestNEXT"
}
```

#### Formato de Salida

```json
{
  "body": "test",
  "remaining": "NEXT"
}
```

### Qué debes hacer paso a paso

1. **Localiza el fin de las cabeceras**:
   - Busca `"\r\n\r\n"` en `raw`. Si no está presente, la petición está malformada: escribe `error` en stderr y sal con código 1.
   - El bloque antes de `"\r\n\r\n"` son las cabeceras; lo que sigue es el flujo de datos.
2. **Encuentra y valida `Content-Length`**:
   - Busca en las cabeceras una línea que empiece por `Content-Length:` (sin distinguir mayúsculas/minúsculas).
   - Extrae el valor numérico y parsealo como entero positivo (`length = parseInt(val, 10)`).
   - Si no existe `Content-Length`, si no es un número válido o si es negativo, emite `error` en stderr y sal con código 1.
3. **Extrae el cuerpo**:
   - Toma los datos posteriores a `"\r\n\r\n"`.
   - Verifica si la longitud disponible es **al menos** `length` bytes.
   - Si hay menos bytes de los declarados en `Content-Length`, el cuerpo está incompleto: reporta `error` en stderr y sal con código 1.
   - Los primeros `length` bytes son el campo `body`.
   - Todo lo que quede después es el campo `remaining`.
4. **Emite la salida**: Escribe el JSON compacto con `body` y `remaining` en stdout.

### Criterios de aceptación

- ✅ Extrae exactamente la cantidad de bytes indicada por `Content-Length`.
- ✅ Coloca cualquier dato posterior en `remaining`.
- ✅ Falla si el cuerpo recibido es más corto que lo indicado por `Content-Length`.
- ✅ Falla con código 1 y `error` en stderr si `Content-Length` no es numérico o no existe.
