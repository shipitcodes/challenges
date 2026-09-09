## Planificación de Descarga: Rarest-First y Asignación de Peers

Para maximizar la disponibilidad en el enjambre, los clientes priorizan descargar las piezas más raras (_rarest-first_). En esta etapa implementarás un planificador que asigna piezas a los peers disponibles respetando un límite de peticiones simultáneas por peer (`maxPerPeer`).

### Modelo mental: Asignación determinista

1. Las piezas pendientes se recorren en su orden natural.
2. Para cada pieza, se busca el primer peer disponible que posea esa pieza y que no haya alcanzado el límite `maxPerPeer`.
3. Si un peer puede tomar la pieza, se registra la asignación `[peer, pieza]`.
4. Si ningún peer puede atenderla, la pieza queda en la lista `pending`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "schedule"`, la lista de `pieces`, la disponibilidad por peer `peers: [[nombre, [piezasDisponibles]], ...]` y `maxPerPeer`. Devolver las asignaciones y piezas pendientes.

#### Formato de Entrada

```json
{
  "op": "schedule",
  "pieces": [0, 1, 2],
  "peers": [
    ["a", [0, 2]],
    ["b", [1, 2]]
  ],
  "maxPerPeer": 1
}
```

#### Formato de Salida

```json
{
  "assignments": [
    ["a", 0],
    ["b", 1]
  ],
  "pending": [2]
}
```

### Qué debes hacer paso a paso

1. **Rastreo de carga por peer**: Lleva la cuenta de cuántas tareas tiene asignadas cada peer (`load = { a: 0, b: 0 }`).
2. **Asignación secuencial**:
   - Para cada pieza en `pieces`:
     - Encuentra el primer peer en `peers` que tenga la pieza en su lista y cuya carga sea menor a `maxPerPeer`.
     - Si existe: asígnala (`assignments.push([peerName, piece])`) e incrementa su carga.
     - Si no hay peer disponible: añade la pieza a `pending`.
3. **Emite la salida**: Escribe `{"assignments": assignments, "pending": pending}` en stdout.

### Criterios de aceptación

- ✅ Asigna piezas respetando la disponibilidad de cada peer y el límite `maxPerPeer`.
- ✅ Coloca piezas no asignables en la lista `pending`.
