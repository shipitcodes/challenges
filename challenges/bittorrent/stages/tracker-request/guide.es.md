## Solicitud al Tracker (Announce URL)

Para descubrir a qué otros clientes (peers) conectarse, el cliente BitTorrent envía una petición HTTP GET al tracker. En esta etapa construirás la URL de consulta con sus parámetros obligatorios y la codificación por porcentaje adecuada del `info_hash`.

### Modelo mental: Codificación de bytes en info_hash

El `info_hash` es una secuencia de 20 bytes binarios. Al transmitirse por URL, cada byte debe codificarse obligatoriamente mediante percent-encoding en mayúsculas (ej. `0x00` -> `%00`, `0x01` -> `%01`).
Parámetros estándar que exige el tracker:

- `info_hash`: Los 20 bytes codificados con `%XX`.
- `peer_id`: Identificador del cliente.
- `port`: Puerto TCP del cliente (ej. 6881).
- `uploaded=0`, `downloaded=0`
- `left`: Bytes pendientes de descarga.
- `compact=1`: Indica al tracker que devuelva la lista de peers en formato binario compacto.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "tracker-url"`, la URL base `base`, `infoHashHex`, `peerId`, `port` y `left`. Ensamblar la URL de anuncio completa.

#### Formato de Entrada

```json
{
  "op": "tracker-url",
  "base": "http://tracker/announce",
  "infoHashHex": "000102",
  "peerId": "-SC0001-abcdefghijkl",
  "port": 6881,
  "left": 4
}
```

#### Formato de Salida

```json
{
  "url": "http://tracker/announce?info_hash=%00%01%02&peer_id=-SC0001-abcdefghijkl&port=6881&uploaded=0&downloaded=0&left=4&compact=1"
}
```

### Qué debes hacer paso a paso

1. **Codifica el `info_hash`**:
   - Toma `infoHashHex` en pares de 2 caracteres (cada byte).
   - Convierte cada par `xx` en `"%" + xx.toUpperCase()`.
2. **Construye los parámetros de consulta**:
   - `info_hash=${encodedHash}`
   - `peer_id=${peerId}`
   - `port=${port}`
   - `uploaded=0`
   - `downloaded=0`
   - `left=${left}`
   - `compact=1`
3. **Une con `base`**: Concatena `base + "?" + params.join("&")`.
4. **Emite la salida**: Escribe `{"url": url}` en stdout.

### Criterios de aceptación

- ✅ Convierte cada byte de `infoHashHex` en formato `%XX`.
- ✅ Incluye todos los parámetros obligatorios del tracker.
