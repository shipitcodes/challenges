## Registro de Escritura Adelantada (Write-Ahead Log - WAL)

La memoria RAM es volátil; si el proceso se detiene abruptamente, los datos en memoria se pierden. Un **Write-Ahead Log (WAL)** garantiza durabilidad escribiendo secuencialmente cada mutación (`put` o `delete`) a un archivo en disco **antes** de aplicarla en la estructura en memoria.

### Modelo mental: Registro binario y Checksum

Cada entrada añadida al archivo de registro contiene:

1. **Longitud de la clave y del valor**: Enteros que indican cuántos bytes ocupa cada campo.
2. **Tipo de operación**: Bandera que indica inserción (`PUT`) o eliminación (`DELETE`).
3. **Checksum (CRC32)**: Suma de verificación calculada sobre los datos para detectar corrupción en disco.
4. **Contenido**: Bytes de la clave y del valor.
   La escritura es de tipo _append-only_ (solo agregar al final), lo que maximiza el rendimiento de escritura en disco.

### Tu objetivo en esta etapa

Implementar el registro persistente de mutaciones en el WAL para `op: "write-ahead-log"`.

#### Formato de Entrada

```json
{
  "op": "write-ahead-log",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "write-ahead-log",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "write-ahead-log"` y `fixture`.
2. **Formatea registros WAL**:
   - Codifica cada mutación con tipo, longitud de clave, longitud de valor, datos y checksum CRC32.
3. **Agrega al archivo de log**: Añade el registro binario al final del archivo WAL.
4. **Emite la salida**: Escribe `{"capability":"write-ahead-log","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Escribe mutaciones secuencialmente en el archivo WAL.
- ✅ Incluye sumas de comprobación para garantizar integridad.
