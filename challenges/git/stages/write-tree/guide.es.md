## Escribir el Working Tree (write-tree Recursivo)

El comando `write-tree` recorre los archivos del directorio de trabajo (omitiendo la carpeta `.git`) y construye un árbol de objetos de abajo hacia arriba: crea blobs para cada archivo y árboles recursivos para cada subdirectorio.

### Modelo mental: Recorrido Bottom-Up del árbol de archivos

1. Se exploran las hojas del sistema de archivos (archivos individuales):
   - Cada archivo se escribe como un objeto `blob` y se obtiene su SHA-1.
2. Por cada subdirectorio:
   - Se recolectan los hashes de sus archivos y subcarpetas hijas.
   - Se construye y escribe el objeto `tree` del subdirectorio y se obtiene su SHA-1.
3. Al alcanzar la raíz del proyecto:
   - Se escribe el árbol raíz (`root tree`), cuyo SHA-1 representará la instantánea completa del proyecto.

### Tu objetivo en esta etapa

Procesar `op: "write-tree"`, construyendo recursivamente todos los blobs y árboles necesarios y guardándolos en `.git/objects`.

#### Formato de Entrada

```json
{
  "op": "write-tree",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "write-tree",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "write-tree"` y `fixture`.
2. **Implementa la función recursiva `buildTree(dirPath)`**:
   - Lee las entradas del directorio (ignora `.git`).
   - Para archivos normales: lee contenido, crea blob comprimido en `.git/objects`, y registra la entrada con modo `100644`.
   - Para ejecutables: registra con modo `100755`.
   - Para subdirectorios: llama recursivamente a `buildTree`, escribe el árbol resultante y regístralo con modo `40000`.
3. **Escribe el árbol**: Serializa las entradas, guárdalas en `.git/objects` y devuelve el hash del árbol raíz.
4. **Emite la salida**: Escribe `{"capability":"write-tree","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Ignora el directorio `.git/`.
- ✅ Crea blobs para archivos y árboles recursivos para subdirectorios.
- ✅ Almacena todos los objetos generados en la base de datos de objetos.
