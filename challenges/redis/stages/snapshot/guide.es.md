## Persistencia RDB: Filtrado y Ordenación de Snapshots

Redis garantiza la durabilidad de los datos en disco mediante capturas puntuales de memoria (_snapshots_ RDB). Al crear un snapshot, las claves que ya han expirado deben omitirse, y el registro resultante debe emitirse de forma determinista.

### Modelo mental: Filtrado de expirados y orden lexicográfico

Al generar una copia de seguridad en el tiempo `nowMs`:

1. Cada registro tiene el formato `[clave, valor, expiraMs]`.
2. **Filtrado**: Si una clave tiene una fecha de expiración y `expiraMs <= nowMs`, la clave está caducada y **no debe incluirse** en el snapshot.
3. **Determinismo**: Para que la copia sea idéntica independientemente del orden interno de la tabla hash, los registros deben ordenarse alfabéticamente por el nombre de la `clave`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "snapshot"`, el reloj actual `nowMs` y una lista de `entries`. Filtrar las claves caducadas y devolver la lista ordenada de registros en el campo `records`.

#### Formato de Entrada

```json
{
  "op": "snapshot",
  "nowMs": 100,
  "entries": [
    ["b", "2", null],
    ["a", "1", 200]
  ]
}
```

#### Formato de Salida

```json
{
  "records": [
    ["a", "1", 200],
    ["b", "2", null]
  ]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica que `op === "snapshot"` y que `nowMs` sea numérico.
2. **Filtra las entradas expiradas**:
   - Itera sobre cada entrada `[key, value, expiraMs]` en `entries`.
   - Si `expiraMs !== null` y `expiraMs <= nowMs`, descarta la entrada.
   - De lo contrario, consérvala en la lista de entradas activas.
3. **Ordena deterministamente**:
   - Ordena las entradas conservadas por el nombre de la clave en orden alfabético ascendente (`a[0].localeCompare(b[0])`).
4. **Emite la salida**: Escribe `{"records": [...]}` como JSON compacto en stdout.

### Criterios de aceptación

- ✅ Omite claves expiradas en el momento `nowMs`.
- ✅ Conserva claves vigentes o que no tienen expiración (`null`).
- ✅ Devuelve los registros ordenados alfabéticamente por clave.
