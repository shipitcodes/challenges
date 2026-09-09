## Decodificación de Cabeceras DNS de Respuesta

Cuando un servidor DNS responde, devuelve los 12 bytes de cabecera con indicadores que describen si la consulta tuvo éxito, si fue truncada o si devolvió un error (RCODE).

### Modelo mental: Desempaquetado de bits en los Flags

De los 12 bytes (24 caracteres hex):

- Bytes 0-1 (hex 0-3): `id` (entero sin signo de 16 bits).
- Bytes 2-3 (hex 4-7): `flags` (16 bits de control):
  - **QR (bit 15)**: Si el bit más significativo es 1, es una respuesta (`response: true`).
  - **TC (bit 9)**: Indicador de truncamiento (`flags & 0x0200 !== 0`).
  - **RCODE (bits 0-3)**: Código de respuesta (`flags & 0x000F`), donde 0 = Sin error (_NoError_), 3 = Nombre no encontrado (_NXDomain_).
- Bytes 4-5: Conteo de preguntas (`question`).
- Bytes 6-7: Conteo de respuestas (`answer`).
- Bytes 8-9: Conteo de autoridades (`authority`).
- Bytes 10-11: Conteo de adicionales (`additional`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "decode-header"` y una cadena `hex` de 24 caracteres. Devolver el desglose estructurado de la cabecera.

#### Formato de Entrada

```json
{
  "op": "decode-header",
  "hex": "123481800001000100000000"
}
```

#### Formato de Salida

```json
{
  "id": 4660,
  "response": true,
  "truncated": false,
  "rcode": 0,
  "counts": {
    "question": 1,
    "answer": 1,
    "authority": 0,
    "additional": 0
  }
}
```

### Qué debes hacer paso a paso

1. **Validación de longitud**: La cadena `hex` debe tener exactamente 24 caracteres (12 bytes). Si no es así, emite `error` en stderr y sal con código 1.
2. **Extrae enteros de 16 bits**:
   - `id`: `parseInt(hex.slice(0, 4), 16)`
   - `flags`: `parseInt(hex.slice(4, 8), 16)`
   - `qd`: `parseInt(hex.slice(8, 12), 16)`
   - `an`: `parseInt(hex.slice(12, 16), 16)`
   - `ns`: `parseInt(hex.slice(16, 20), 16)`
   - `ar`: `parseInt(hex.slice(20, 24), 16)`
3. **Calcula campos booleanos y rcode**:
   - `response`: `(flags & 0x8000) !== 0`
   - `truncated`: `(flags & 0x0200) !== 0`
   - `rcode`: `flags & 0x000F`
4. **Emite la salida**: Escribe el JSON estructurado en stdout.

### Criterios de aceptación

- ✅ Extrae con precisión los valores de 16 bits.
- ✅ Interpreta correctamente las banderas de bits (QR, TC, RCODE).
- ✅ Rechaza cadenas con longitud diferente a 24 caracteres hex.
