## Decodificación de Peers en Formato Compacto

Cuando un tracker responde a una solicitud con `compact=1`, devuelve una cadena binaria donde cada peer ocupa exactamente **6 bytes**: 4 bytes para la dirección IPv4 y 2 bytes para el puerto en orden big-endian.

### Modelo mental: 6 bytes por Peer

Cada bloque de 6 bytes (12 caracteres hexadecimales) representa:
`"7f0000011ae1"`:

- **IPv4 (4 bytes = 8 caracteres hex)**: `7f 00 00 01` -> `127.0.0.1`
- **Puerto (2 bytes = 4 caracteres hex)**: `1ae1` -> `0x1ae1` = `6881`

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "compact-peers"` y una cadena `hex`. Decodificar todos los peers en pares `[ip, puerto]`.

#### Formato de Entrada

```json
{
  "op": "compact-peers",
  "hex": "7f0000011ae17f0000011ae2"
}
```

#### Formato de Salida

```json
{
  "peers": [
    ["127.0.0.1", 6881],
    ["127.0.0.1", 6882]
  ]
}
```

### Qué debes hacer paso a paso

1. **Valida la longitud**: La longitud de `hex` debe ser múltiplo exacto de 12 (6 bytes por peer). Si no, emite `error` en stderr y sal con código 1.
2. **Para cada bloque de 12 caracteres**:
   - Extrae los primeros 8 caracteres para la IP:
     - Byte 0: `parseInt(hex.slice(i, i+2), 16)`
     - Byte 1: `parseInt(hex.slice(i+2, i+4), 16)`
     - Byte 2: `parseInt(hex.slice(i+4, i+6), 16)`
     - Byte 3: `parseInt(hex.slice(i+6, i+8), 16)`
     - Forma la IP: `"${b0}.${b1}.${b2}.${b3}"`.
   - Extrae los siguientes 4 caracteres para el puerto:
     - `parseInt(hex.slice(i+8, i+12), 16)`.
   - Agrega `[ip, port]` a la lista `peers`.
3. **Emite la salida**: Escribe `{"peers": [...]}` en stdout.

### Criterios de aceptación

- ✅ Decodifica múltiples peers en bloques de 6 bytes.
- ✅ Parsea correctamente la IP y el puerto de 16 bits en orden big-endian.
