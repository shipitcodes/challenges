## Enmarcado de Mensajes de Peers (Framing)

Tras el handshake, todos los mensajes de BitTorrent utilizan un prefijo de longitud de 4 bytes:

- Si la longitud es `0`: Es un mensaje **keep-alive** (sin ID ni carga útil).
- Si la longitud es $> 0$: El siguiente byte es el `id` del mensaje, y los restantes `longitud - 1` bytes son el `payloadHex`.

### Modelo mental: Acumulación de fragmentos en stream

En la red, los mensajes pueden llegar divididos en varios trozos (`chunksHex`). El analizador debe concatenar los datos y procesar tantos mensajes completos como sea posible, guardando cualquier residuo incompleto en `remainingHex`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "frame-messages"` y `chunksHex`. Extraer todos los mensajes completos y devolver el remanente.

#### Formato de Entrada

```json
{
  "op": "frame-messages",
  "chunksHex": ["00000001", "020000000000"]
}
```

#### Formato de Salida

```json
{
  "messages": [{ "id": 2, "payloadHex": "" }, { "keepAlive": true }],
  "remainingHex": ""
}
```

### Qué debes hacer paso a paso

1. **Concatena los trozos**: `buffer = chunksHex.join("")`.
2. **Bucle de extracción de mensajes**:
   - Mientras haya al menos 8 caracteres hex (4 bytes de longitud):
     - Lee los primeros 8 caracteres como entero: `len = parseInt(buffer.slice(0, 8), 16)`.
     - Si `len === 0`: es keep-alive. Agrega `{"keepAlive": true}` a `messages` y recorta los 8 caracteres.
     - Si `len > 0`:
       - Necesitamos `8 + len * 2` caracteres en total.
       - Si `buffer.length < 8 + len * 2`: el mensaje está incompleto, detén el bucle.
       - El byte del ID son los siguientes 2 caracteres: `id = parseInt(buffer.slice(8, 10), 16)`.
       - El payload son los caracteres restantes hasta el fin del mensaje: `payloadHex = buffer.slice(10, 8 + len * 2)`.
       - Agrega `{"id": id, "payloadHex": payloadHex}` a `messages`.
       - Recorta `8 + len * 2` caracteres del buffer.
3. **El buffer restante es `remainingHex`**.
4. **Emite la salida**: Escribe `{"messages": messages, "remainingHex": remainingHex}` en stdout.

### Criterios de aceptación

- ✅ Decodifica mensajes regulares con ID y payload.
- ✅ Reconoce mensajes keep-alive (longitud 0).
- ✅ Coloca datos incompletos en `remainingHex`.
