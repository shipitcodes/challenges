## Análisis de Flujo de Control: Inicialización y Retornos

El análisis de flujo recorre los caminos de ejecución del programa para detectar dos problemas comunes:

1. **Uso antes de inicializar**: Leer una variable antes de que se le haya asignado un valor garantizado.
2. **Retorno faltante**: Funciones no-void donde algún camino de ejecución puede terminar sin una sentencia `return`.

### Modelo mental: Grafo de flujo de control y asignación definitiva

- Cada rama de un `if` debe garantizar un `return` para que la función se considere completada. Si el `else` falta o no retorna, el camino cae fuera y requiere un retorno posterior.
- Una variable solo se considera inicializada si ha recibido un valor en **todos** los caminos previos que llegan a ese punto del código.

### Tu objetivo en esta etapa

Realizar el análisis de flujo de control para `op: "flow-analysis"`.

#### Formato de Entrada

```json
{
  "op": "flow-analysis",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "flow-analysis",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "flow-analysis"` y `fixture`.
2. **Comprueba inicialización de variables**: Rastrea variables inicializadas en cada rama.
3. **Comprueba completitud de retornos**: Asegura que toda función con tipo de retorno retorne en cada bifurcación.
4. **Emite la salida**: Escribe `{"capability":"flow-analysis","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Detecta lecturas de variables no inicializadas.
- ✅ Verifica que todas las ramas de funciones con retorno contengan `return`.
