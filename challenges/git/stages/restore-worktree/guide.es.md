## Restaurar el Directorio de Trabajo (restore-worktree)

El comando de restauración (`git restore`) limpia el directorio de trabajo devolviéndolo al estado exacto del árbol del commit actual: elimina archivos sobrantes no registrados y restaura cualquier archivo modificado a su contenido original.

### Modelo mental: Limpieza y reconciliación de archivos

1. **Lectura del árbol de referencia**:
   - Se lee el árbol del commit actual referenciado por `HEAD`.
2. **Restauración de archivos modificados**:
   - Todo archivo existente cuyo contenido o permisos hayan cambiado se sobrescribe con el blob correspondiente del árbol.
3. **Limpieza de archivos huérfanos**:
   - Todo archivo en el directorio de trabajo que no exista en el árbol de referencia se elimina.
4. **Resultado**: El directorio de trabajo coincide bit a bit con el árbol de Git.

### Tu objetivo en esta etapa

Implementar `op: "restore-worktree"`, reconciliando completamente el directorio de trabajo con la instantánea del árbol.

#### Formato de Entrada

```json
{
  "op": "restore-worktree",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "restore-worktree",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "restore-worktree"` y `fixture`.
2. **Carga el árbol de HEAD**: Obtén la lista esperada de archivos y sus blobs.
3. **Reconcilia archivos**:
   - Restaura archivos modificados a su contenido original.
   - Elimina archivos y carpetas sobrantes que no figuren en el árbol.
4. **Emite la salida**: Escribe `{"capability":"restore-worktree","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Restaura archivos modificados al contenido del blob del commit.
- ✅ Elimina archivos que no pertenecen al árbol.
- ✅ Deja el directorio de trabajo en un estado limpio.
