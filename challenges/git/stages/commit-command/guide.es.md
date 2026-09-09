## El Flujo Completo del Comando Commit

El comando de alto nivel `git commit` orquesta todos los componentes construidos anteriormente en una única operación atómica: escribe el árbol del directorio de trabajo, crea el objeto commit enlazándolo con el commit actual como padre, y actualiza la rama activa.

### Modelo mental: La tubería de creación de un commit

1. **Escribir el árbol (`write-tree`)**:
   - Se crea el árbol del directorio actual y se obtiene el hash del árbol raíz (`root_tree_sha`).
2. **Obtener el commit actual (padre)**:
   - Se resuelve `HEAD` para encontrar el commit anterior. Si la rama es nueva y no tiene commits previos, no hay padre (_initial commit_).
3. **Crear el objeto commit (`commit-object`)**:
   - Se crea el commit con el `root_tree_sha`, el `parent_sha` (si existe), los datos de autor/confirmador y el mensaje.
4. **Actualizar la referencia**:
   - Se actualiza el archivo de la rama apuntada por `HEAD` (ej. `.git/refs/heads/main`) con el nuevo hash del commit creado.

### Tu objetivo en esta etapa

Implementar el flujo integral de `commit-command`, enlazando la instantánea del árbol con el grafo de historial.

#### Formato de Entrada

```json
{
  "op": "commit-command",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "commit-command",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "commit-command"` y `fixture`.
2. **Genera el nuevo árbol**: Recorre el working tree y genera el objeto `tree`.
3. **Resuelve el padre**: Lee el commit actual a través de `HEAD`.
4. **Crea y almacena el commit**: Construye el objeto commit y guárdalo comprimido.
5. **Avanza la rama**: Escribe el nuevo hash en la rama actual.
6. **Emite la salida**: Escribe `{"capability":"commit-command","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Conecta write-tree, creación de commit y avance de referencias.
- ✅ Gestiona commits iniciales (sin padre) y commits posteriores (con padre).
