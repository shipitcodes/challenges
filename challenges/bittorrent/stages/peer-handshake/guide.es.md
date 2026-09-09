## Handshake entre Peers

Al conectar con otro peer por TCP, lo primero que intercambian es un mensaje de saludo (_Handshake_) de longitud fija de **68 bytes**.

### Modelo mental: Estructura del Handshake

El handshake se compone de 5 campos contiguos:

1. **Longitud del protocolo (1 byte)**: El entero `19` (`0x13`).
2. **Identificador del protocolo (19 bytes ASCII)**: La cadena fija `"BitTorrent protocol"`.
3. **Bytes reservados (8 bytes)**: Utilizados para extensiones (`0x0000000000000000`).
4. **Info Hash (20 bytes)**: El hash SHA-1 del torrent.
5. **Peer ID (20 bytes)**: El identificador del cliente.
   Longitud total fija: $1 + 19 + 8 + 20 + 20 = 68$ bytes.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "handshake-fields"` y los componentes del handshake. Validar y reportar la longitud total del handshake y la longitud del nombre del protocolo.

#### Formato de Entrada

```json
{
  "op": "handshake-fields",
  "protocol": "BitTorrent protocol",
  "reservedHex": "0000000000000000",
  "infoHashHex": "0000000000000000000000000000000000000000",
  "peerId": "-SC0001-abcdefghijkl"
}
```

#### Formato de Salida

```json
{
  "length": 68,
  "protocolLength": 19
}
```

### Qué debes hacer paso a paso

1. **Valida los componentes del handshake**:
   - `protocol` debe ser `"BitTorrent protocol"` (longitud 19).
   - `reservedHex` debe tener 16 caracteres hex (8 bytes).
   - `infoHashHex` debe tener 40 caracteres hex (20 bytes).
   - `peerId` debe tener 20 caracteres (20 bytes).
2. **Si algún campo es inválido**: Escribe `error` en stderr y sal con código 1.
3. **Calcula longitudes**: `length = 68`, `protocolLength = 19`.
4. **Emite la salida**: Escribe `{"length": 68, "protocolLength": 19}` en stdout.

### Criterios de aceptación

- ✅ Valida la especificación exacta del handshake de 68 bytes de BitTorrent.
