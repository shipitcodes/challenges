## Ensamblaje Final del Archivo Completo

Una vez que todas las piezas han sido descargadas y verificadas, el cliente las une en orden numérico para reconstruir el archivo original.

### Modelo mental: Concatenación ordenada de piezas

Las piezas pueden llegar en cualquier orden:

- `[[2, "6768"], [0, "616263"], [1, "646566"]]`
  El ensamblador ordena las piezas por su índice numérico (`0, 1, 2`) y concatena sus representaciones hexadecimales para formar el archivo final de `length` bytes.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "assemble-file"`, la longitud total `length`, el tamaño de pieza `pieceLength` y la lista de piezas descargadas `pieces: [[índice, hex], ...]`. Devolver el archivo completo en hexadecimal y el número de piezas completadas.

#### Formato de Entrada

```json
{
  "op": "assemble-file",
  "length": 8,
  "pieceLength": 3,
  "pieces": [
    [2, "6768"],
    [0, "616263"],
    [1, "646566"]
  ]
}
```

#### Formato de Salida

```json
{
  "hex": "6162636465666768",
  "completed": 3,
  "total": 3
}
```

### Qué debes hacer paso a paso

1. **Calcula el total de piezas**: `total = Math.ceil(length / pieceLength)`.
2. **Ordena las piezas por índice**:
   - Ordena el arreglo `pieces` de menor a mayor por su primer elemento (`p[0]`).
3. **Concatena el contenido**:
   - Une las cadenas hexadecimales en orden: `hex = sortedPieces.map(p => p[1]).join("")`.
4. **Calcula piezas completadas**: `completed = pieces.length`.
5. **Emite la salida**: Escribe `{"hex": hex, "completed": completed, "total": total}` en stdout.

### Criterios de aceptación

- ✅ Reordena piezas recibidas fuera de secuencia.
- ✅ Ensambla la cadena hexadecimal continua del archivo completo.
- ✅ Reporta el conteo de piezas completadas y totales.
