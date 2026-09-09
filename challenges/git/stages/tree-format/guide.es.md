## Formato de Objeto Árbol (Tree Entries)

Un objeto **tree** (árbol) representa un directorio en Git. Asocia nombres de archivos y subdirectorios con sus respectivos hashes SHA-1 y modos de permisos del sistema de archivos.

### Modelo mental: Codificación binaria de entradas de árbol

A diferencia de los blobs, los árboles tienen un formato binario compacto:

1. **Cabecera**: `tree <longitud_total_en_bytes>\0`
2. **Secuencia de entradas**: Cada entrada contiene:
   - Modo de archivo en octal como texto sin ceros iniciales (ej. `100644` para archivos normales, `100755` para ejecutables, `40000` para subdirectorios).
   - Un espacio en blanco (` `).
   - El nombre del archivo o subdirectorio (ej. `main.py`).
   - Un byte nulo (`\0`).
   - **20 bytes binarios crudos** del hash SHA-1 (no la cadena hexadecimal de 40 caracteres, sino los 20 bytes binarios resultantes de decodificar el hex).
3. **Ordenamiento**: Las entradas dentro de un árbol deben estar ordenadas alfabéticamente por nombre de archivo.

### Tu objetivo en esta etapa

Implementar la serialización y validación del formato binario de objetos tipo `tree`.

#### Formato de Entrada

```json
{
  "op": "tree-format",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "tree-format",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "tree-format"` y `fixture`.
2. **Codifica cada entrada de árbol**:
   - Concatena `${mode} ${name}\0`.
   - Convierte el hash SHA-1 de 40 caracteres hexadecimales a un búfer binario de 20 bytes (`Buffer.from(shaHex, "hex")`).
   - Concatena los 20 bytes.
3. **Ordena las entradas**: Ordena los nombres según la regla de ordenamiento canónica de Git (orden de bytes ASCII).
4. **Prefija la cabecera**: Añade `tree ${totalBytes}\0` al inicio y calcula el SHA-1 del árbol.
5. **Emite la salida**: Escribe `{"capability":"tree-format","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Codifica entradas de árbol con modo, nombre, separador nulo y 20 bytes SHA-1.
- ✅ Mantiene el orden canónico de entradas por nombre.
