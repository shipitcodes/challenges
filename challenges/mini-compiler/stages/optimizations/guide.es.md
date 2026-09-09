## Optimizaciones de Compilador: Plegado de Constantes y Código Muerto

La última fase de un compilador optimiza el código para que sea más rápido y compacto. Dos optimizaciones fundamentales son:

1. **Plegado de Constantes (Constant Folding)**: Evaluar en tiempo de compilación expresiones cuyos operandos son conocidos (por ejemplo, `2 + 3` se pliega directamente al valor `5` en el AST antes de generar bytecode).
2. **Eliminación de Saltos Inútiles y Código Muerto**: Suprimir instrucciones de salto redundantes o ramas inalcanzables (como un `if (false)`).

### Modelo mental: Simplificación de árboles AST

- Recorrido del AST de abajo hacia arriba:
  - Si un nodo binario `op` tiene como hijo izquierdo un literal numérico y como hijo derecho otro literal numérico, se calcula el resultado aritmético y se reemplaza el nodo binario por un único nodo literal con el resultado precalculado.

### Tu objetivo en esta etapa

Implementar optimizaciones de plegado de constantes y simplificación para `op: "optimizations"`.

#### Formato de Entrada

```json
{
  "op": "optimizations",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "optimizations",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "optimizations"` y `fixture`.
2. **Implementa plegado de constantes**: Evalúa operaciones aritméticas entre literales constantes en el AST.
3. **Elimina código muerto**: Simplifica condicionales con condiciones constantes predecibles.
4. **Emite la salida**: Escribe `{"capability":"optimizations","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Pliega expresiones constantes aritméticas en tiempo de compilación.
- ✅ Simplifica ramas condicionales muertas.
