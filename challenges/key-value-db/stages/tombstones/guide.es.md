## Ciclo de Vida de Lápidas (Persistent Tombstones)

Las lápidas (_tombstones_) deben persistir en las SSTables para garantizar que las claves eliminadas no "revivan" al consultar archivos más antiguos. Sin embargo, no pueden conservarse para siempre porque desperdiciarían espacio en disco.

### Modelo mental: ¿Cuándo es seguro destruir una lápida?

- Si un archivo en el Nivel 0 contiene una lápida para la clave `"x"`, debe conservarla para eclipsar las versiones de `"x"` en el Nivel 1 o 2.
- Una lápida **solo puede eliminarse definitivamente** cuando se compacta en el nivel más bajo y antiguo del árbol (o cuando se tiene la certeza de que ningún nivel inferior contiene una versión previa de esa clave).

### Tu objetivo en esta etapa

Gestionar la persistencia y eliminación segura de tombstones para `op: "tombstones"`.

#### Formato de Entrada

```json
{
  "op": "tombstones",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "tombstones",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "tombstones"` y `fixture`.
2. **Persiste tombstones**: Conserva las marcas de borrado durante volcados y compactaciones intermedias.
3. **Eliminación segura**: Descarta las lápidas únicamente cuando no existan versiones más antiguas en niveles inferiores.
4. **Emite la salida**: Escribe `{"capability":"tombstones","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Impide la reaparición de claves eliminadas conservando tombstones.
- ✅ Depura tombstones únicamente en el nivel más profundo.
