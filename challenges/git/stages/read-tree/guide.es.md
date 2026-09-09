## Leer Árboles (read-tree y Reconstrucción)

La operación inversa a escribir árboles es inspeccionar y leer la estructura jerárquica de un árbol existente a partir de su hash SHA-1.

### Modelo mental: Desempaquetado de entradas de árbol

Al leer un objeto árbol:

1. Se localiza y descomprime el objeto con `cat-file`.
2. Se itera leyendo la secuencia de entradas binarias:
   - Modo (octal hasta el espacio).
   - Nombre (cadena hasta el byte nulo).
   - SHA-1 binario (siguientes 20 bytes), que se convierten a su representación hexadecimal de 40 caracteres.
3. Si una entrada tiene modo `40000` (directorio), su hash apunta a otro objeto árbol que puede leerse recursivamente. Si tiene modo `100644` o `100755`, apunta a un blob.

### Tu objetivo en esta etapa

Implementar `op: "read-tree"`, parseando la estructura interna de un árbol y permitiendo la inspección de su contenido.

#### Formato de Entrada

```json
{
  "op": "read-tree",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "read-tree",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "read-tree"` y `fixture`.
2. **Lee el objeto árbol**: Descomprime el objeto especificado por su hash.
3. **Parsea las entradas**:
   - Itera consumiendo `mode`, `name` y los 20 bytes binarios de hash SHA-1.
   - Convierte los 20 bytes a cadena hexadecimal de 40 caracteres.
4. **Emite la salida**: Escribe `{"capability":"read-tree","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Parsea correctamente entradas binarias de árboles.
- ✅ Convierte los 20 bytes binarios de SHA-1 a formato hexadecimal de 40 caracteres.
