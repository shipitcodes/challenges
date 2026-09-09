## Control de Flujo: Condicionales (if/else) y Bucles (while)

Las estructuras de control de flujo permiten bifurcar la ejecución o repetir bloques de código basándose en condiciones booleanas.

### Modelo mental: Nodos de bifurcación y bucles en el AST

- **Condicional (`IfStmt`)**:
  - Expresión condicional (`condition`).
  - Bloque ejecutado si es verdadero (`thenBranch`).
  - Bloque opcional ejecutado si es falso (`elseBranch`, que puede ser otro `if` anidado o un bloque directo).
- **Bucle (`WhileStmt`)**:
  - Expresión condicional que se evalúa antes de cada iteración.
  - Bloque de cuerpo (`body`) que se repite mientras la condición sea verdadera.

### Tu objetivo en esta etapa

Integrar nodos de control de flujo `if` y `while` en el AST para `op: "control-flow"`.

#### Formato de Entrada

```json
{
  "op": "control-flow",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "control-flow",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "control-flow"` y `fixture`.
2. **Parsea `if`**:
   - Consume la condición entre paréntesis o delimitada.
   - Parsea el bloque `then`.
   - Si el siguiente token es `else`, parsea la rama correspondiente.
3. **Parsea `while`**:
   - Consume la condición y parsea el bloque de cuerpo.
4. **Emite la salida**: Escribe `{"capability":"control-flow","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Parsea `if` con ramas `else` opcionales.
- ✅ Parsea bucles `while`.
