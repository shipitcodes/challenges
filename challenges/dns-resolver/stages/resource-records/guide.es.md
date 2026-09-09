## Decodificación de Registros de Recursos (RDATA Tipo A)

En una respuesta DNS, los registros de tipo `A` contienen direcciones IPv4 empaquetadas en exactamente 4 bytes binarios (_RDATA_). En esta etapa decodificarás esos 4 bytes a la representación estándar de puntos decimales.

### Modelo mental: Cuatro octetos IPv4

Los 4 bytes binarios representan los cuatro octetos de una dirección IP:
`"5db8d822"` ->

- Octeto 1: `0x5d` = 93
- Octeto 2: `0xb8` = 184
- Octeto 3: `0xd8` = 216
- Octeto 4: `0x22` = 34
  Dirección resultante: `"93.184.216.34"`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "decode-a-rdata"` y `hex` de 8 caracteres (4 bytes). Devolver la dirección en `address`.

#### Formato de Entrada

```json
{
  "op": "decode-a-rdata",
  "hex": "5db8d822"
}
```

#### Formato de Salida

```json
{
  "address": "93.184.216.34"
}
```

### Qué debes hacer paso a paso

1. **Validación**: Verifica que `hex` tenga exactamente 8 caracteres (4 bytes). Si no, emite `error` en stderr y sal con código 1.
2. **Parsea cada octeto**:
   - Octeto 1: `parseInt(hex.slice(0, 2), 16)`
   - Octeto 2: `parseInt(hex.slice(2, 4), 16)`
   - Octeto 3: `parseInt(hex.slice(4, 6), 16)`
   - Octeto 4: `parseInt(hex.slice(6, 8), 16)`
3. **Une con puntos**: Forma la cadena `"${o1}.${o2}.${o3}.${o4}"`.
4. **Emite la salida**: Escribe `{"address": "<ip>"}` en stdout.

### Criterios de aceptación

- ✅ Convierte con precisión los 4 bytes a formato decimal separado por puntos.
- ✅ Rechaza longitudes incorrectas con código 1 y `error` en stderr.
