## Coalescencia de Bloques Libres (Free List Coalescing)

Cuando varios objetos contiguos mueren, dejan pequeños bloques libres adyacentes. Si no se unen (_coalescen_), la memoria se fragmenta en pedazos diminutos donde no caben objetos nuevos.

### Modelo mental: Fusión de bloques contiguos

Dos bloques libres `[inicio1, tam1]` e `[inicio2, tam2]` son contiguos si:
`inicio1 + tam1 === inicio2`
En ese caso, se fusionan en un único bloque continuo:
`[inicio1, tam1 + tam2]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "coalesce"` y la lista de bloques libres `free: [[inicio, tamaño], ...]`. Devolver la lista consolidada de bloques libres.

#### Formato de Entrada

```json
{
  "op": "coalesce",
  "free": [
    [0, 8],
    [8, 16],
    [32, 8]
  ]
}
```

#### Formato de Salida

```json
{
  "free": [
    [0, 24],
    [32, 8]
  ]
}
```

### Qué debes hacer paso a paso

1. **Ordena los bloques por dirección de inicio**:
   - Asegura que los bloques estén ordenados ascendentemente por su desplazamiento (`b[0]`).
2. **Fusiona bloques adyacentes**:
   - Inicializa `merged = []`.
   - Para cada bloque `[start, size]`:
     - Si `merged` está vacío: añade `[start, size]`.
     - Si `merged` no está vacío:
       - Toma el último bloque en `merged`: `last = merged[merged.length - 1]`.
       - Si `last[0] + last[1] === start`: son adyacentes. Modifica el tamaño de `last`: `last[1] += size`.
       - De lo contrario: añade `[start, size]` a `merged`.
3. **Emite la salida**: Escribe `{"free": merged}` en stdout.

### Criterios de aceptación

- ✅ Une todos los bloques libres consecutivos adyacentes.
- ✅ Preserva los bloques que están separados por memoria ocupada.
