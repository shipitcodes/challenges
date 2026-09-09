## Clausuras Léxicas (Lexical Closures)

Cuando una función `lambda` se crea dentro de otra función, debe capturar el entorno léxico en el que fue creada (_closure_), de modo que pueda acceder a las variables del ámbito exterior incluso después de que la función externa haya terminado de ejecutarse.

### Modelo mental: Clausura = Código + Entorno Capturado

```lisp
(define make (lambda (x) (lambda (y) (+ x y))))
(define add3 (make 3))
(add3 4) ; Devuelve 7 porque recuerda que x = 3
```

Al evaluar `(lambda (y) ...)`, el objeto de función resultante guarda una referencia al entorno actual donde `x = 3`. Cuando más tarde se invoca `add3 4`, el nuevo entorno hijo tiene como padre el entorno capturado, permitiendo resolver `x` con éxito.

### Tu objetivo en esta etapa

Hacer que las funciones `lambda` capturen el entorno léxico activo en el momento de su definición.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(begin (define make (lambda (x) (lambda (y) (+ x y)))) ((make 3) 4))"
}
```

#### Formato de Salida

```json
{
  "value": 7
}
```

### Qué debes hacer paso a paso

1. **Guarda el entorno en la clausura**: Al crear la función en `lambda`, guarda una referencia al `env` actual en el objeto: `{ params, body, capturedEnv: env }`.
2. **Invoca usando el entorno capturado**: Al llamar a la función, el nuevo marco local de parámetros debe tener como padre a `capturedEnv`, no al entorno global ni al punto de llamada.
3. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ Las funciones recuerdan y acceden a las variables de sus ámbitos léxicos circundantes.
