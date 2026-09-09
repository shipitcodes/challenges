## Evaluación de Expresiones Aritméticas (+, -, *, /)

En esta etapa construirás el evaluador recursivo (`eval`) para expresiones aritméticas en notación prefija (_prefix notation_).

### Modelo mental: Notación prefija y evaluación recursiva

En notación prefija, el operador siempre precede a los operandos:
`(+ 1 (* 2 3))` ->

1. Evalúa el primer operando: `1`.
2. Evalúa el segundo operando: `(* 2 3)` -> $2 	imes 3 = 6$.
3. Aplica la suma: $1 + 6 = 7$.
   Las operaciones soportan número variable de argumentos:

- `(+ 1 2 3 4)` -> 10
- `(* 2 3 4)` -> 24

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "eval"` y el código `source`. Evaluar las expresiones aritméticas y devolver el resultado numérico en `value`.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(+ 1 (* 2 3))"
}
```

#### Formato de Salida

```json
{
  "value": 7
}
```

### Qué debes hacer paso a paso

1. **Parsea la expresión**: Lee `source` para obtener el AST.
2. **Implementa `evaluate(ast, env)`**:
   - Si es un número: devuélvelo tal cual.
   - Si es una lista `[op, ...args]`:
     - Evalúa recursivamente cada argumento en `args`.
     - Si `op === "+"`: suma todos los argumentos evaluados (`args.reduce((a, b) => a + b, 0)`).
     - Si `op === "*"`: multiplica todos los argumentos (`args.reduce((a, b) => a * b, 1)`).
     - Si `op === "-"`: resta los operandos sucesivos del primero.
     - Si `op === "/"`: divide los operandos sucesivos del primero.
3. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ Evalúa expresiones aritméticas anidadas arbitrariamente.
- ✅ Soporta operaciones con múltiples argumentos.
