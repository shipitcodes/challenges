## Funciones en el AST: Parámetros, Retorno y Llamadas

Las funciones encapsulan unidades reutilizables de código con sus propios parámetros y tipo de retorno.

### Modelo mental: Definiciones e invocaciones de funciones

- **Definición de Función (`FnDecl`)**:
  - Nombre de la función.
  - Lista de parámetros formales: cada uno con nombre y tipo (`x: int, y: int`).
  - Tipo de retorno explícito o implícito (`-> int`).
  - Bloque de cuerpo con sentencias.
- **Sentencia Return (`ReturnStmt`)**: Expresión devuelta al llamador terminada en `;`.
- **Expresión de Llamada (`CallExpr`)**: Identificador de función seguido de argumentos evaluados entre paréntesis: `add(1, 2)`.

### Tu objetivo en esta etapa

Parsear declaraciones de funciones, llamadas y sentencias return para `op: "functions-ast"`.

#### Formato de Entrada

```json
{
  "op": "functions-ast",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "functions-ast",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "functions-ast"` y `fixture`.
2. **Parsea declaraciones `fn`**:
   - Lee el nombre, la lista de parámetros `(param: tipo, ...)`, el tipo de retorno y el cuerpo.
3. **Parsea llamadas**: Reconoce identificadores seguidos de `(` como expresiones de llamada.
4. **Emite la salida**: Escribe `{"capability":"functions-ast","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Parsea parámetros tipados y valores de retorno.
- ✅ Construye expresiones de llamada con argumentos ordenados.
