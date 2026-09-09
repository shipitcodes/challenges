## Compactación por Niveles (Levelled Compaction)

Con el tiempo, las múltiples SSTables generadas saturan el disco y degradan la velocidad de lectura. La **compactación** lee varias SSTables con rangos de claves solapados, fusiona sus contenidos descartando versiones obsoletas y tombstones caducados, y genera nuevas SSTables limpias y no solapadas.

### Modelo mental: Fusión y reemplazo atómico

1. Se seleccionan tablas solapadas del Nivel $L$ y Nivel $L+1$.
2. Se fusionan sus entradas mediante un iterador ordenado (merge sort).
3. Se escriben las nuevas tablas del Nivel $L+1$.
4. Se eliminan atómicamente las tablas de origen antiguas.
5. Las lecturas no se bloquean durante el proceso.

### Tu objetivo en esta etapa

Implementar la compactación atómica de SSTables para `op: "level-compaction"`.

#### Formato de Entrada

```json
{
  "op": "level-compaction",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "level-compaction",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "level-compaction"` y `fixture`.
2. **Fusiona tablas**: Combina las SSTables de entrada en orden ordenado descartando valores duplicados más antiguos.
3. **Reemplazo atómico**: Actualiza el manifiesto de archivos eliminando las tablas viejas.
4. **Emite la salida**: Escribe `{"capability":"level-compaction","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Fusiona SSTables solapadas eliminando duplicados.
- ✅ Mantiene la atomicidad en la actualización de metadatos de archivos.
