## Unión de Capas de Sistema de Ficheros (OverlayFS y Whiteouts)

Las imágenes de contenedor se construyen mediante capas apiladas (_layers_). Para combinar estas capas en un único sistema de archivos visible (_rootfs_), los sistemas como OverlayFS utilizan archivos especiales llamados **whiteouts** (`.wh.<nombre>`) para indicar que un archivo de una capa inferior ha sido eliminado.

### Modelo mental: Fusión de capas y eliminación con Whiteouts

Las capas se procesan secuencialmente desde la inferior (capa 0) hacia las superiores:

1. Cada capa es un objeto que mapea rutas de archivo a contenidos: `{ "a": "1", "x": "old" }`.
2. Una capa superior puede sobreescribir un archivo existente (actualizando su valor) o añadir archivos nuevos.
3. Si una capa contiene una clave que comienza por `".wh."` (por ejemplo `".wh.x": ""`):
   - Indica que el archivo `"x"` fue borrado en esa capa.
   - El archivo `"x"` se elimina del diccionario final.
   - El archivo de control `".wh.x"` tampoco debe aparecer en el resultado final.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "merge-layers"` y la lista de capas `layers`. Devolver el estado final consolidado de los archivos en `files`.

#### Formato de Entrada

```json
{
  "op": "merge-layers",
  "layers": [
    { "a": "1", "x": "old" },
    { ".wh.x": "", "b": "2" }
  ]
}
```

#### Formato de Salida

```json
{
  "files": {
    "a": "1",
    "b": "2"
  }
}
```

### Qué debes hacer paso a paso

1. **Inicializa el acumulador**: `files = {}`.
2. **Aplica cada capa en orden**:
   - Para cada capa en `layers`:
     - Para cada par `[key, value]`:
       - Si `key.startsWith(".wh.")`:
         - Extrae el nombre del archivo borrado: `deletedKey = key.slice(4)`.
         - Elimina esa clave del acumulador: `delete files[deletedKey]`.
       - Si no empieza con `".wh."`:
         - Asigna `files[key] = value`.
3. **Emite la salida**: Escribe `{"files": files}` en stdout.

### Criterios de aceptación

- ✅ Aplica capas de forma acumulativa en el orden recibido.
- ✅ Procesa archivos whiteout (`.wh.*`) eliminando el archivo objetivo sin incluir el whiteout en el resultado final.
