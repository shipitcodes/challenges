## Gestión de Reintentos y Penalización de Peers

Si una pieza descargada de un peer falla la verificación de hash SHA-1 o se produce un error de red, el cliente no debe descartar la pieza: debe penalizar al peer infractor y reasignar la pieza a otro candidato disponible.

### Modelo mental: Penalización y selección de alternativa

1. El peer infractor (`failedPeer`) se incluye en la lista de peers penalizados (`penalized`).
2. Se selecciona el primer peer candidato en `candidates` que **no** esté en la lista de penalizados.
3. Se devuelve el peer alternativo asignado para la reintento.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "retry"`, la pieza `piece`, el `failedPeer`, la razón `reason` y la lista de `candidates`. Determinar el nuevo peer y la lista de penalizados.

#### Formato de Entrada

```json
{
  "op": "retry",
  "piece": 2,
  "failedPeer": "a",
  "reason": "hash-mismatch",
  "candidates": ["a", "b"]
}
```

#### Formato de Salida

```json
{
  "peer": "b",
  "penalized": ["a"]
}
```

### Qué debes hacer paso a paso

1. **Registra la penalización**: Agrega `failedPeer` a la lista `penalized`.
2. **Selecciona un candidato alternativo**:
   - Recorre `candidates` en orden.
   - Elige el primer peer que no esté en `penalized`.
3. **Emite la salida**: Escribe `{"peer": chosenPeer, "penalized": penalized}` en stdout.

### Criterios de aceptación

- ✅ Penaliza al peer fallido.
- ✅ Reasigna la descarga al siguiente candidato no penalizado.
