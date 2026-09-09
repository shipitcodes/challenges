## Codificación de Preguntas DNS (QNAME y QTYPE)

La sección de pregunta de un paquete DNS contiene el nombre de dominio consultado (ej. `"www.example.com"`), el tipo de registro (ej. `A`) y la clase (habitualmente Internet, `IN = 1`).

### Modelo mental: Formato de etiquetas DNS (QNAME)

En DNS, los nombres no usan puntos separadores en el binario; se codifican como una secuencia de **etiquetas con prefijo de longitud**:

- Cada etiqueta consta de un byte con la longitud del texto, seguido de los bytes ASCII del texto.
- La secuencia termina obligatoriamente con un byte nulo (`0x00`).
- Ejemplo para `"www.example.com"`:
  - `"www"`: longitud 3 (`0x03`) + `"www"` (`77 77 77`) -> `03777777`
  - `"example"`: longitud 7 (`0x07`) + `"example"` (`65 78 61 6d 70 6c 65`) -> `076578616d706c65`
  - `"com"`: longitud 3 (`0x03`) + `"com"` (`63 6f 6d`) -> `03636f6d`
  - Fin de nombre: byte `0x00` (`00`).
- Al final se añaden:
  - **QTYPE (2 bytes)**: `A` = `0x0001` (`"0001"`).
  - **QCLASS (2 bytes)**: `IN` (Internet) = `0x0001` (`"0001"`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "encode-question"`, el nombre `name` y el tipo `type`. Codificar la sección de pregunta completa en hexadecimal minúsculo.

#### Formato de Entrada

```json
{
  "op": "encode-question",
  "name": "www.example.com",
  "type": "A"
}
```

#### Output Format

```json
{
  "hex": "03777777076578616d706c6503636f6d0000010001"
}
```

### Qué debes hacer paso a paso

1. **Codifica el nombre de dominio**:
   - Divide `name` por los puntos (`.`).
   - Para cada etiqueta:
     - Convierte la longitud de la etiqueta a 1 byte hex (`len.toString(16).padStart(2, '0')`).
     - Convierte cada carácter ASCII a 2 dígitos hex.
   - Añade el byte terminador `"00"`.
2. **Codifica el tipo (QTYPE)**:
   - Si `type === "A"`: `0x0001` (`"0001"`).
   - Si `type === "CNAME"`: `0x0005` (`"0005"`).
   - Si `type === "NS"`: `0x0002` (`"0002"`).
3. **Codifica la clase (QCLASS)**:
   - Clase Internet `IN`: `0x0001` (`"0001"`).
4. **Emite la salida**: Concatena nombre, tipo y clase y escribe `{"hex": "<cadena>"}` en stdout.

### Criterios de aceptación

- ✅ Codifica etiquetas con prefijo de longitud y byte nulo de terminación.
- ✅ Añade QTYPE y QCLASS de 2 bytes cada uno.
- ✅ Salida en hexadecimal minúsculo.
