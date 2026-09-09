## Disparadores de Recolección (Trigger Heuristics)

Ejecutar el recolector de basura en cada asignación ralentizaría enormemente el programa. Por ello, el recolector solo se activa cuando la memoria ocupada supera un umbral de saturación (`threshold`, por ejemplo 80% de la capacidad).

### Modelo mental: Decisión de disparo y memoria recuperada

- **Condición de disparo**:
  `tasaUso = allocated / capacity`
  Si `tasaUso >= threshold`: `collect = true`. Si no: `collect = false`.
- **Memoria reclamada**:
  `reclaimed = allocated - liveAfter`
- **Siguiente umbral**:
  Se conserva el umbral establecido (`nextThreshold = threshold`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "trigger"`, `allocated`, `capacity`, `threshold` y `liveAfter`. Devolver si se disparó la recolección, cuántos bytes se reclamaron y el próximo umbral.

#### Formato de Entrada

```json
{
  "op": "trigger",
  "allocated": 90,
  "capacity": 100,
  "threshold": 0.8,
  "liveAfter": 40
}
```

#### Formato de Salida

```json
{
  "collect": true,
  "reclaimed": 50,
  "nextThreshold": 0.8
}
```

### Qué debes hacer paso a paso

1. **Calcula la tasa de uso**: `usage = allocated / capacity`.
2. **Determina si se dispara**: `collect = usage >= threshold`.
3. **Calcula bytes reclamados**: `reclaimed = collect ? (allocated - liveAfter) : 0`.
4. **Emite la salida**: Escribe `{"collect": collect, "reclaimed": reclaimed, "nextThreshold": threshold}` en stdout.

### Criterios de aceptación

- ✅ Dispara la recolección cuando el uso alcanza o supera el umbral.
- ✅ Calcula correctamente la memoria liberada.
