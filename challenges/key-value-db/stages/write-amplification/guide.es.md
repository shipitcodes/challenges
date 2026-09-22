## Medición de Amplificación de Escritura (Write Amplification)

La **amplificación de escritura (Write Amplification Factor - WAF)** mide cuántos bytes se escriben realmente en disco por cada byte lógico solicitado por el usuario:
$$\text{WAF} = \frac{\text{Bytes totales escritos en disco (WAL + SSTables + Compactación)}}{\text{Bytes lógicos escritos por el usuario}}$$

### Modelo mental: Contabilidad de telemetría de E/S

- Cada `put` del usuario incrementa los bytes lógicos.
- Cada escritura en el WAL suma a los bytes en disco.
- Cada volcado de Memtable suma a los bytes en disco.
- Cada ronda de compactación reescribe datos en disco, incrementando la amplificación.

### Tu objetivo en esta etapa

Reportar con precisión la contabilidad de bytes escritos y la tasa de amplificación para `op: "write-amplification"`.

#### Formato de Entrada

```json
{
  "op": "write-amplification",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "write-amplification",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "write-amplification"` y `fixture`.
2. **Calcula métricas**: Registra bytes lógicos de usuario y bytes físicos volcados en WAL, SSTables y compactación.
3. **Emite la salida**: Escribe `{"capability":"write-amplification","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Registra métricas acumulativas de bytes lógicos y físicos.
- ✅ Calcula correctamente el factor de amplificación de escritura.
