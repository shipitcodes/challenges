## Profundidad de Campo y Límite de Rebotes (Depth & Performance)

Para completar un trazador de rayos fotorrealista, se añaden dos elementos cruciales:

1. **Profundidad de Campo (Defocus Blur)**: Simula lentes fotográficas reales con apertura física, desenfocando objetos alejados del plano focal.
2. **Límite de Rebotes**: Acota la recursión de rayos rebotados (ej. máximo 50 rebotes) para evitar bucles infinitos entre espejos y optimizar el rendimiento.

### Modelo mental: Lente delgada y recursión acotada

- **Lente delgada**: Los rayos no parten de un único punto de origen, sino de un disco de apertura física aleatorio alrededor del centro de la lente.
- **Límite de profundidad**:
  - Si un rayo alcanza `profundidad <= 0`, deja de rebotar y devuelve negro $(0, 0, 0)$.

### Tu objetivo en esta etapa

Integrar profundidad de campo y acotar la profundidad de rebotes para `op: "depth-and-performance"`.

#### Formato de Entrada

```json
{
  "op": "depth-and-performance",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "depth-and-performance",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "depth-and-performance"` y `fixture`.
2. **Limita rebotes recursivos**: Detén la dispersión de rayos cuando el contador de rebotes llegue a cero.
3. **Simula lente fotográfica**: Muestrea el disco de apertura para generar rayos con desenfoque de profundidad.
4. **Emite la salida**: Escribe `{"capability":"depth-and-performance","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Acota la recursión de rayos evitando desbordamientos de pila.
- ✅ Simula apertura física y plano focal.
