## Fase de Marcado (Mark Phase: Tracing de Grafo)

En un recolector Mark-and-Sweep, la fase de marcado recorre el grafo de objetos alcanzables a partir de las raíces y marca cada objeto visitado como vivo.

### Modelo mental: Búsqueda en Grafo (BFS / DFS)

1. Se parte de las raíces iniciales (`roots`).
2. Se encola cada raíz en una lista de trabajo (_worklist_).
3. Mientras haya objetos por visitar:
   - Se toma una dirección del objeto.
   - Si no ha sido marcado previamente, se añade a la lista de marcados.
   - Se examinan sus referencias salientes (`refs`) y se añaden a la lista de trabajo.
4. Al terminar el recorrido, los objetos marcados se devuelven ordenados numéricamente en `marked`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "mark"`, las `roots` y los objetos del grafo `objects: [{"at": direccion, "refs": [punteros]}, ...]`. Devolver la lista ordenada de direcciones alcanzables en `marked`.

#### Formato de Entrada

```json
{
  "op": "mark",
  "roots": [0],
  "objects": [
    { "at": 0, "refs": [16] },
    { "at": 16, "refs": [0] },
    { "at": 32, "refs": [] }
  ]
}
```

#### Formato de Salida

```json
{
  "marked": [0, 16]
}
```

### Qué debes hacer paso a paso

1. **Crea el mapa de adyacencia de objetos**:
   - Indexa `objects` por su dirección `at`: `objMap[at] = refs`.
2. **Recorrido de grafo**:
   - Inicializa `visited = new Set()` y una cola `queue = [...roots]`.
   - Mientras `queue.length > 0`:
     - Extrae la siguiente dirección: `curr = queue.shift()`.
     - Si no está en `visited` y existe en `objMap`:
       - Añade `curr` a `visited`.
       - Para cada referencia en `objMap[curr]`: encola la referencia.
3. **Ordena los resultados**: Convierte `visited` en un arreglo y ordénalo numéricamente de menor a mayor (`arr.sort((a, b) => a - b)`).
4. **Emite la salida**: Escribe `{"marked": marked}` en stdout.

### Criterios de aceptación

- ✅ Marca todos los objetos transitivamente alcanzables desde las raíces.
- ✅ Maneja referencias circulares (ciclos) sin entrar en bucles infinitos.
- ✅ Omite objetos huérfanos inalcanzables.
