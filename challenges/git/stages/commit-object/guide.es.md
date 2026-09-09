## Crear Objetos Commit (commit-tree)

Un **commit** en Git es un objeto de texto inmutable que congela una instantánea del proyecto. Asocia el hash de un árbol raíz (`tree`), cero o más commits antecesores (`parent`), la información del autor y del confirmador, y un mensaje descriptivo.

### Modelo mental: Formato textual de un objeto Commit

Un objeto commit sigue la estructura:

```text
commit <longitud_en_bytes>\0tree <hash_del_arbol_raiz>
parent <hash_del_commit_padre>
author Nombre <correo@dominio.com> 1700000000 +0000
committer Nombre <correo@dominio.com> 1700000000 +0000

Mensaje del commit aquí
```

- Si es el commit inicial (_root commit_), no lleva línea `parent`.
- Si es un commit posterior, incluye una o más líneas `parent <sha>`.
- La cabecera y los metadatos se separan del mensaje mediante una línea en blanco obligatoria (`\n\n`).
- Todo el texto se comprime con zlib y se guarda en `.git/objects/XX/YYYY...`.

### Tu objetivo en esta etapa

Implementar `op: "commit-object"`, ensamblando los campos del commit, calculando su SHA-1 y almacenándolo comprimido.

#### Formato de Entrada

```json
{
  "op": "commit-object",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "commit-object",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "commit-object"` y `fixture`.
2. **Formatea el contenido del commit**:
   - Agrega `tree <treeSha>\n`.
   - Si existe commit padre: agrega `parent <parentSha>\n`.
   - Agrega líneas de `author` y `committer` con timestamp y zona horaria.
   - Agrega salto de línea separador `\n`.
   - Agrega el mensaje de commit terminado en salto de línea.
3. **Prefija con la cabecera**: `commit ${contenido.length}\0` + contenido.
4. **Comprime y guarda**: Comprime con zlib y almacena bajo `.git/objects/`.
5. **Emite la salida**: Escribe `{"capability":"commit-object","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Construye commits con `tree`, `parent`, `author`, `committer` y mensaje.
- ✅ Separa los metadatos del mensaje con una línea en blanco.
- ✅ Almacena el objeto commit comprimido en el repositorio.
