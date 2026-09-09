## Optimización de Llamadas de Cola (Tail Call Optimization - TCO)

En lenguajes funcionales como Scheme/Lisp, los bucles se expresan mediante recursión. Para que una recursión profunda (como 10,000 iteraciones) no agote la pila de llamadas (_stack overflow_), el intérprete debe implementar **Tail Call Optimization (TCO)**.

### Modelo mental: Reutilización de marcos en posición de cola

Si una llamada a una función es la última operación que realiza una función antes de retornar (posición de cola), no es necesario apilar un nuevo marco en la pila del host: se pueden actualizar los parámetros del entorno actual y saltar de nuevo al inicio del cuerpo en un bucle `while` iterativo.

### Tu objetivo en esta etapa

Evaluar recursiones en posición de cola sin desbordar la pila de llamadas nativa.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(begin (define loop (lambda (n acc) (if (= n 0) acc (loop (- n 1) (+ acc 1))))) (loop 10000 0))"
}
```

#### Formato de Salida

```json
{
  "value": 10000
}
```

### Qué debes hacer paso a paso

1. **Bucle de trampolín o evaluación iterativa**:
   - Transforma el evaluador principal en un bucle `while`: en lugar de invocar recursivamente a `evaluate` para la llamada de cola, actualiza la expresión actual `ast` y el `env` y continúa la siguiente iteración del bucle.
2. **Posición de cola en `if`**: Las ramas `then` y `else` de un `if` heredan la posición de cola.
3. **Posición de cola en `begin`**: La última expresión de un `begin` hereda la posición de cola.
4. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ Ejecuta recursiones de 10,000 o más llamadas sin desbordamiento de pila.
