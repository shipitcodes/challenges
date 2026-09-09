## Fase de Barrido (Sweep Phase)

Tras la fase de marcado, la fase de barrido (_Sweep_) recorre linealmente todo el heap:

- Los objetos que tienen la bandera de marcado activa (`marked === true`) se conservan en la lista de objetos vivos (`live`).
- Los objetos no marcados (`marked === false`) han muerto; su memoria se recupera y se añade a la lista de bloques libres (`free: [[inicio, tamaño], ...]`).

### Modelo mental: Separación de vivos y libres

Cada entrada en `objects` tiene el formato `[direccion, marked, tamaño]`:

- `[0, true, 16]`: Marcado vivo -> se agrega `0` a `live`.
- `[16, false, 8]`: No marcado (muerto) -> se agrega `[16, 8]` a `free`.
- `[24, true, 8]`: Marcado vivo -> se agrega `24` a `live`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "sweep"` y la lista de objetos del heap `objects: [[at, marked, size], ...]`. Devolver `live` y `free`.

#### Formato de Entrada

```json
{
  "op": "sweep",
  "objects": [
    [0, true, 16],
    [16, false, 8],
    [24, true, 8]
  ]
}
```

#### Formato de Salida

```json
{
  "live": [0, 24],
  "free": [[16, 8]]
}
```

### Qué debes hacer paso a paso

1. **Inicializa acumuladores**: `live = []`, `free = []`.
2. **Recorre linealmente los objetos**:
   - Para cada `[at, marked, size]` en `objects`:
     - Si `marked === true`: agrega `at` a `live`.
     - Si `marked === false`: agrega `[at, size]` a `free`.
3. **Emite la salida**: Escribe `{"live": live, "free": free}` en stdout.

### Criterios de aceptación

- ✅ Conserva los objetos marcados en `live`.
- ✅ Recupera la memoria de los objetos no marcados en `free`.
