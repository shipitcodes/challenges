## Identificación de Raíces del Recolector (GC Roots)

El recolector de basura debe saber desde dónde comenzar el rastreo. Las **raíces (GC Roots)** son punteros que provienen de la pila de ejecución o variables globales que apuntan directamente al inicio de un objeto válido en el heap.

### Modelo mental: Filtrado de candidatos válidos

En un entorno real, la pila contiene enteros y punteros mezclados (_candidatos conservadores_). Un candidato es una raíz válida si y solo si:

- Es exactamente igual a la dirección de inicio (`at`) de uno de los objetos asignados en el heap.
- Punteros que caen en medio de un objeto o fuera del heap no son raíces válidas.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "roots"`, los objetos del heap `heap: [[inicio, tamaño], ...]` y una lista de direcciones candidatas `candidates`. Devolver únicamente los candidatos que correspondan a inicios de objetos válidos en `roots`.

#### Formato de Entrada

```json
{
  "op": "roots",
  "heap": [
    [0, 16],
    [16, 16]
  ],
  "candidates": [0, 7, 16, 99]
}
```

#### Formato de Salida

```json
{
  "roots": [0, 16]
}
```

### Qué debes hacer paso a paso

1. **Construye el conjunto de direcciones válidas**:
   - Extrae el primer elemento de cada bloque en `heap` (`validStarts = new Set(heap.map(b => b[0]))`).
2. **Filtra los candidatos**:
   - Para cada valor en `candidates`:
     - Si `validStarts.has(candidate)`: consérvalo.
3. **Emite la salida**: Escribe `{"roots": rootsFiltrados}` en stdout.

### Criterios de aceptación

- ✅ Conserva solo candidatos que coincidan con la dirección de inicio de un objeto.
- ✅ Descarta punteros internos y direcciones fuera del heap.
