## Formas Especiales: define, if, begin y Comparaciones

No todas las listas en Lisp evalúan todos sus argumentos de antemano. Las **formas especiales** tienen reglas de evaluación propias:

- `(define <var> <expr>)`: Evalúa la expresión y almacena el resultado en el entorno actual.
- `(if <cond> <si-verdadero> <si-falso>)`: Evalúa la condición. Si es verdadera (`#t` o cualquier valor distinto de `#f`), evalúa únicamente la rama verdadera; si es falsa (`#f`), evalúa la rama falsa.
- `(begin <expr1> <expr2> ...)`: Evalúa secuencialmente las expresiones y devuelve el resultado de la última.
- Comparaciones numéricas: `>`, `<`, `=`, `>=`, `<=`.

### Modelo mental: Evaluación perezosa y control de flujo

A diferencia de una función ordinaria, `if` **no debe** evaluar ambas ramas: solo evalúa la rama seleccionada por la condición.

### Tu objetivo en esta etapa

Soportar las formas especiales `define`, `if`, `begin` y operadores relacionales.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(begin (define x 4) (if (> x 3) x 0))"
}
```

#### Formato de Salida

```json
{
  "value": 4
}
```

### Qué debes hacer paso a paso

1. **Interpreta `define`**: Evalúa el valor y guárdalo en el entorno actual.
2. **Interpreta `if`**:
   - Evalúa `cond`.
   - Si `cond !== false && cond !== "#f"`: evalúa y devuelve `thenBranch`.
   - De lo contrario: evalúa y devuelve `elseBranch`.
3. **Interpreta `begin`**:
   - Itera por las expresiones secundarias evaluándolas en orden. Devuelve el valor de la última.
4. **Implementa comparadores**: `>`, `<`, `=`. Devuelven booleano (`true`/`false` o `#t`/`#f`).
5. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ `define` introduce nuevas variables en el entorno.
- ✅ `if` evalúa condicionalmente solo la rama correspondiente.
- ✅ `begin` ejecuta secuencias de sentencias.
