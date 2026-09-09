## Metaprogramación: quote (') y Macros (define-macro)

La propiedad homoicónica de Lisp significa que el código y los datos tienen la misma representación. Con `quote` (o el atajo `'`), una expresión se toma literalmente como datos sin evaluarse. Con `define-macro`, una función recibe el código de sus argumentos sin evaluar y devuelve un nuevo código que se evalúa en su lugar.

### Modelo mental: Expansión de Macros y Quote

- `'x` o `(quote x)`: Devuelve el símbolo `"x"` sin buscarlo en el entorno.
- `'(1 2 3)`: Devuelve la lista `[1, 2, 3]` tal cual.
- `(define-macro name (lambda (args...) body))`:
  - Al invocar `(name ...)`, los argumentos **no** se evalúan.
  - Se ejecuta el cuerpo del macro para generar un nuevo AST (_macro expansion_).
  - El AST resultante se evalúa inmediatamente.

### Tu objetivo en esta etapa

Soportar la forma especial `quote` y la definición y expansión de macros con `define-macro`.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(begin (define-macro unless (lambda (c x) (list 'if c '() x))) (unless #f 42))"
}
```

#### Formato de Salida

```json
{
  "value": 42
}
```

### Qué debes hacer paso a paso

1. **Implementa `quote`**: Devuelve el argumento directamente sin evaluarlo.
2. **Implementa `define-macro`**: Registra el macro en el entorno marcado con una bandera especial.
3. **Expande macros**: Antes de evaluar una lista cuyo operador sea un macro, pasa los argumentos crudos al macro, obtén la expresión expandida y evalúala.
4. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ `quote` trata expresiones como datos puros.
- ✅ `define-macro` transforma código en tiempo de ejecución antes de evaluarlo.
