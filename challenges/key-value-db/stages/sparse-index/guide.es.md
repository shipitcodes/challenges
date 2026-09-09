## Índice Disperso en Memoria (Sparse Index)

Para no cargar toda la SSTable en memoria ni hacer búsquedas lineales en disco, se mantiene un **Índice Disperso (Sparse Index)**: almacena una muestra de claves (por ejemplo, la primera clave de cada bloque de 4 KB) junto con su desplazamiento (_offset_) de inicio en el archivo.

### Modelo mental: Acotamiento de rango por búsqueda binaria

- El índice disperso contiene pares `[clave, offset]`:
  - `["apple", 0]`, `["mango", 4096]`, `["zebra", 8192]`
- Para buscar la clave `"lemon"`:
  - Se realiza una búsqueda binaria en el índice disperso en memoria.
  - Como `"apple" <= "lemon" < "mango"`, la clave **solo** puede estar en el bloque que inicia en el offset `0`.
  - El motor solo necesita leer ese bloque de 4 KB de disco.

### Tu objetivo en esta etapa

Implementar el índice disperso para reducir las lecturas a disco en `op: "sparse-index"`.

#### Formato de Entrada

```json
{
  "op": "sparse-index",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "sparse-index",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "sparse-index"` y `fixture`.
2. **Construye el índice disperso**: Registra claves representativas y sus offsets al escribir la SSTable.
3. **Búsqueda binaria**: Localiza el bloque candidato acotando los offsets de inicio y fin.
4. **Emite la salida**: Escribe `{"capability":"sparse-index","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Acota el bloque contenedor mediante búsqueda binaria en el índice disperso.
- ✅ Minimiza el volumen de bytes leídos desde disco.
