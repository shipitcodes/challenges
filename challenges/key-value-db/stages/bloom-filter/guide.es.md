## Filtro de Bloom (Descarte de Ausencias sin Falsos Negativos)

Si una clave no existe en la base de datos, buscar en cada SSTable en disco generaría múltiples lecturas costosas. Un **Filtro de Bloom** es una estructura probabilística compacta en memoria que puede determinar con certeza del 100% si una clave **no** está en la SSTable.

### Modelo mental: Propiedades matemáticas del Filtro de Bloom

- Un arreglo de bits de tamaño $m$ y $k$ funciones de hash.
- Para insertar una clave: se calculan sus $k$ hashes y se colocan en 1 los bits correspondientes.
- Para consultar una clave:
  - Si **al menos uno** de los $k$ bits está en 0: **es imposible que la clave exista** en la SSTable. Se descarta la tabla inmediatamente sin tocar el disco (cero falsos negativos).
  - Si todos los $k$ bits están en 1: la clave **posiblemente** existe; se procede a leer el archivo en disco (posibles falsos positivos controlados).

### Tu objetivo en esta etapa

Implementar el filtro de Bloom asociado a cada SSTable para `op: "bloom-filter"`.

#### Formato de Entrada

```json
{
  "op": "bloom-filter",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "bloom-filter",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "bloom-filter"` y `fixture`.
2. **Inicializa el vector de bits**: Configura el vector de bits y las funciones de hash (ej. MurmurHash3 o hashes independientes).
3. **Agrega claves y consulta**:
   - Descarta inmediatamente claves ausentes cuando algún bit sea 0.
4. **Emite la salida**: Escribe `{"capability":"bloom-filter","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Cero falsos negativos: nunca descarta una clave que realmente existe en la SSTable.
- ✅ Evita lecturas innecesarias en disco para claves inexistentes.
