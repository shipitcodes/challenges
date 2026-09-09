## Compactación de Memoria (Sliding Compaction)

Incluso con coalescencia, el heap puede sufrir fragmentación externa donde hay suficiente memoria total pero dispersa en huecos aislados. La **compactación** desplaza todos los objetos vivos hacia un extremo del heap para formar un único bloque contiguo libre.

### Modelo mental: Desplazamiento y actualización de punteros

1. **Deslizamiento (_Sliding_)**: Los objetos vivos se reubican secuencialmente a partir del offset 0:
   - El primer objeto se mueve a la dirección `0`.
   - El segundo objeto se mueve a `0 + tamañoPrimerObjeto`, y así sucesivamente.
2. **Actualización de punteros (_Pointer Forwarding_)**: Todas las referencias internas (`refs`) que apuntaban a las direcciones anteriores deben actualizarse para que apunten a las nuevas direcciones de los objetos reubicados.
3. **Métricas**: `movedBytes` cuenta cuántos bytes de objetos cambiaron efectivamente de ubicación.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "compact"` y los objetos vivos `objects: [{"at": dir, "size": tam, "refs": [...]}, ...]`. Devolver los objetos reubicados con sus referencias actualizadas y los bytes desplazados.

#### Formato de Entrada

```json
{
  "op": "compact",
  "objects": [
    { "at": 0, "size": 8, "refs": [24] },
    { "at": 24, "size": 8, "refs": [] }
  ]
}
```

#### Formato de Salida

```json
{
  "objects": [
    { "at": 0, "size": 8, "refs": [8] },
    { "at": 8, "size": 8, "refs": [] }
  ],
  "movedBytes": 8
}
```

### Qué debes hacer paso a paso

1. **Calcula las nuevas direcciones (Forwarding Table)**:
   - Inicializa `nextAt = 0`, `movedBytes = 0` y una tabla de mapeo `forwarding = {}`.
   - Para cada objeto en `objects`:
     - `forwarding[obj.at] = nextAt`.
     - Si `obj.at !== nextAt`: incrementa `movedBytes += obj.size`.
     - Avanza `nextAt += obj.size`.
2. **Actualiza los objetos y sus referencias**:
   - Para cada objeto:
     - Asigna su nueva dirección: `at: forwarding[obj.at]`.
     - Actualiza cada referencia en `refs`: `ref => forwarding[ref] ?? ref`.
3. **Emite la salida**: Escribe `{"objects": newObjects, "movedBytes": movedBytes}` en stdout.

### Criterios de aceptación

- ✅ Compacta objetos contiguamente desde la dirección 0.
- ✅ Actualiza todas las referencias de punteros a sus nuevas ubicaciones.
- ✅ Calcula con precisión los bytes totales que cambiaron de posición.
