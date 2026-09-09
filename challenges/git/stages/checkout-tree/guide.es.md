## Checkout Seguro (checkout-tree y Protección de Cambios)

El comando `checkout` permite cambiar a otra rama o commit, actualizando los archivos del directorio de trabajo para reflejar con exactitud el árbol de la versión seleccionada. Debe ser **seguro**: si el usuario tiene cambios locales no guardados que serían sobrescritos por el checkout, la operación debe abortarse para evitar pérdida de datos.

### Modelo mental: Materialización de archivos y salvaguarda

1. **Inspección del commit destino**:
   - Se lee el commit de destino y se obtiene su `tree`.
2. **Verificación de colisiones**:
   - Se comprueba si algún archivo local modificado en el directorio de trabajo sería sobrescrito por un archivo del árbol destino.
   - Si hay conflicto: se cancela la operación informando el error sin alterar ningún archivo.
3. **Materialización**:
   - Se crean o reemplazan los archivos con los contenidos de los blobs correspondientes y sus permisos exactos (`100644` o `100755`).
   - Se actualiza `.git/HEAD` para apuntar a la nueva rama o commit.

### Tu objetivo en esta etapa

Implementar `op: "checkout-tree"`, materializando árboles de commits y rechazando sobrescrituras inseguras.

#### Formato de Entrada

```json
{
  "op": "checkout-tree",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "checkout-tree",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "checkout-tree"` y `fixture`.
2. **Inspecciona el árbol destino**: Lee recursivamente el árbol del commit objetivo.
3. **Protege modificaciones locales**: Valida que ningún archivo modificado sea sobrescrito de forma destructiva.
4. **Escribe los archivos**: Escribe los contenidos de los blobs respetando la estructura de directorios y permisos.
5. **Actualiza HEAD**: Apunta `HEAD` a la nueva referencia o commit.
6. **Emite la salida**: Escribe `{"capability":"checkout-tree","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Materializa archivos y directorios desde el árbol de objetos.
- ✅ Conserva permisos de ejecutables (`100755`).
- ✅ Protege cambios locales no guardados contra sobrescritura accidental.
