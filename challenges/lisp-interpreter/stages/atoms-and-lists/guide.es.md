## Parser S-Expression: Átomos y Listas Anidadas

Una vez que el código está tokenizado, el lector (_Reader_) transforma la secuencia plana de tokens en un Árbol de Sintaxis Abstracta (AST) compuesto por átomos (números, símbolos, booleanos) y listas anidadas representadas como arreglos.

### Modelo mental: Tipos de datos en el AST

- **Números**: Si un token coincide con un patrón numérico entero (ej. `"12"`, `"-3"`), se convierte a tipo numérico (`12`, `-3`).
- **Símbolos**: Cadenas de identificadores que no son números (ej. `"+"`, `"list"`, `"x"`) se conservan como cadenas.
- **Listas**: Una secuencia iniciada por `"("` y terminada por `")"` se convierte en un arreglo que contiene los elementos parseados recursivamente.
- **Ejemplo**: `"(+ 1 (* 2 3))"` -> `["+", 1, ["*", 2, 3]]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "read"` y `source`. Parsear la expresión S-Expression y devolver el árbol en `ast`.

#### Formato de Entrada

```json
{
  "op": "read",
  "source": "(+ 1 (* 2 3))"
}
```

#### Formato de Salida

```json
{
  "ast": ["+", 1, ["*", 2, 3]]
}
```

### Qué debes hacer paso a paso

1. **Tokeniza la entrada**: Usa el tokenizador de la etapa anterior para obtener el arreglo de tokens.
2. **Parser recursivo `readFromTokens(tokens)`**:
   - Si no quedan tokens: error de fin inesperado.
   - Extrae el primer token: `t = tokens.shift()`.
   - Si `t === "("`:
     - Inicializa una lista vacía `list = []`.
     - Mientras el siguiente token no sea `")"`:
       - Añade recursivamente `readFromTokens(tokens)` a `list`.
     - Consume el `")"` de cierre.
     - Devuelve `list`.
   - Si `t` es un número: devuelve `Number(t)`.
   - De lo contrario: devuelve el símbolo `t` como cadena.
3. **Emite la salida**: Escribe `{"ast": ast}` en stdout.

### Criterios de aceptación

- ✅ Convierte tokens numéricos a valores numéricos nativos.
- ✅ Construye listas anidadas usando arreglos nativos.
- ✅ Preserva los nombres de símbolos intactos.
