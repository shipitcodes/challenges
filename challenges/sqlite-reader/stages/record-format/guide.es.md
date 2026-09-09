## Decodificación del Formato de Registros (Serial Types)

En una hoja de tabla B-tree (`0x0d`), cada celda contiene el tamaño del payload (varint), el `rowid` (varint) y el **registro de columnas**. El registro describe los tipos y valores de cada columna mediante códigos llamados **Serial Types**.

### Modelo mental: Cabecera de tipos y datos de columna

1. **Cabecera del registro**:
   - Inicia con un varint que indica la longitud total de la cabecera del registro en bytes (incluyendo el propio varint).
   - A continuación, una secuencia de varints, uno por cada columna, indicando su **Serial Type**:
     - `0`: NULL (0 bytes de datos).
     - `1`: Entero de 8 bits con signo (1 byte).
     - `2`: Entero de 16 bits big-endian (2 bytes).
     - `3`: Entero de 24 bits big-endian (3 bytes).
     - `4`: Entero de 32 bits big-endian (4 bytes).
     - `5`: Entero de 48 bits big-endian (6 bytes).
     - `6`: Entero de 64 bits big-endian (8 bytes).
     - `7`: Flotante IEEE 754 de 64 bits (8 bytes).
     - `8`: Entero constante 0 (0 bytes de datos).
     - `9`: Entero constante 1 (0 bytes de datos).
     - $N \ge 12$ y par: BLOB de $(N - 12) / 2$ bytes.
     - $N \ge 13$ e impar: Cadena de texto UTF-8 de $(N - 13) / 2$ bytes.
2. **Cuerpo de datos**: Inmediatamente tras la cabecera del registro, los bytes de cada columna se leen secuencialmente según la longitud determinada por su serial type.

### Tu objetivo en esta etapa

Decodificar registros SQLite a partir de sus Serial Types para `op: "record-format"`.

#### Formato de Entrada

```json
{
  "op": "record-format",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "record-format",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "record-format"` y `fixture`.
2. **Decodifica cabecera de registro**: Parsea los varints de serial types.
3. **Extrae valores de columna**: Lee los bytes correspondientes a cada tipo serial y conviértelos a enteros, flotantes o cadenas UTF-8.
4. **Emite la salida**: Escribe `{"capability":"record-format","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Decodifica los códigos de serial types para enteros, texto y nulos.
- ✅ Extrae valores de columna respetando longitudes binarias.
