## Búsqueda Recursiva y Omisión de Ficheros Binarios (-r)

Cuando se ejecuta `grep -r`, la herramienta inspecciona un árbol de directorios completo. En esta etapa aprenderás a filtrar archivos binarios y a formatear los resultados con el formato canónico `archivo:linea:contenido`.

### Modelo mental: Detección de binarios y formato canónico

1. **Archivos binarios**: `grep` evita buscar en archivos binarios (ejecutables, imágenes) para no llenar el terminal de caracteres de control corruptos. Un archivo se considera binario si contiene el byte nulo (`\0` o `\u0000`). Todo archivo binario debe **ignorarse**.
2. **Determinismo y orden**: Los nombres de archivo deben procesarse en **orden alfabético ascendente** (`"a.txt"` antes que `"b.txt"`).
3. **Formato de resultado**: Cada línea coincidente se formatea como:
   `"<nombre_archivo>:<numero_linea_1_indexada>:<texto_linea>"`

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "search-tree"`, el `pattern` y un mapa de archivos `tree: { [nombre]: [contenido] }`. Devolver la lista ordenada de coincidencias con su ubicación.

#### Formato de Entrada

```json
{
  "op": "search-tree",
  "pattern": "TODO",
  "tree": {
    "b.txt": "TODO\n",
    "a.txt": "ok\nTODO\n",
    "bin.dat": "\u0000TODO"
  }
}
```

#### Formato de Salida

```json
{
  "matches": ["a.txt:2:TODO", "b.txt:1:TODO"],
  "exit": 0
}
```

### Qué debes hacer paso a paso

1. **Lectura y ordenación de ficheros**:
   - Obtén la lista de nombres de archivo: `filenames = Object.keys(tree)`.
   - Ordénalos alfabéticamente: `filenames.sort()`.
2. **Filtra archivos binarios**:
   - Para cada archivo, revisa si su contenido incluye el carácter nulo `"\0"` o `"\u0000"`. Si lo contiene, descarta el archivo por completo.
3. **Busca en archivos de texto**:
   - Para cada archivo de texto ordenado:
     - Divide su contenido en líneas.
     - Para cada línea (con `lineNum = 1, 2, ...`):
       - Si la línea contiene `pattern`: agrega `filename + ":" + lineNum + ":" + line` a la lista `matches`.
4. **Calcula `exit`**: `0` si se encontró al menos una coincidencia; `1` si no hubo ninguna.
5. **Emite la salida**: Escribe `{"matches": [...], "exit": <0 o 1>}` en stdout.

### Criterios de aceptación

- ✅ Omite automáticamente archivos que contengan bytes nulos.
- ✅ Procesa archivos en orden alfabético estricto.
- ✅ Formatea los resultados como `archivo:linea:contenido`.
