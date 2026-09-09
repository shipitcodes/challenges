## Simulación de Autómata Finito No Determinista (Thompson NFA)

Los motores basados exclusivamente en retroceso recursivo sufren de **retroceso catastrófico** ($O(2^N)$) en patrones con ambigüedad como `(a|aa)*b` ante cadenas con muchas `a` seguidas que no terminan en `b`. La construcción de Thompson y la simulación directa de NFA garantizan tiempo de ejecución lineal $O(N 	imes M)$.

### Modelo mental: Seguimiento de conjunto de estados activos

En un NFA:

1. En lugar de explorar una ruta y retroceder si falla, el motor mantiene un **conjunto de todos los estados activos simultáneos**.
2. Por cada carácter del texto de entrada:
   - Se calculan todos los siguientes estados alcanzables desde el conjunto actual.
   - Se expanden las transiciones épsilon ($epsilon$).
   - Si el conjunto de estados activos queda vacío, la cadena no coincide.
3. El número de pasos de cómputo está estrictamente acotado proporcionalmente al tamaño del texto y patrón (`stepsAtMost`).

### Tu objetivo en esta etapa

Evaluar patrones patológicos mediante simulación de NFA en tiempo lineal bajo `op: "nfa-match"`.

#### Formato de Entrada

```json
{
  "op": "nfa-match",
  "pattern": "(a|aa)*b",
  "text": "aaaaaaaaaaaaaaaaab"
}
```

#### Formato de Salida

```json
{
  "matched": true,
  "stepsAtMost": 5000
}
```

### Qué debes hacer paso a paso

1. **Construye el grafo del NFA**: Genera estados con transiciones por carácter y transiciones épsilon ($epsilon$).
2. **Simulación paso a paso**:
   - Inicializa el conjunto de estados activos con la clausura-épsilon del estado inicial.
   - Para cada carácter en `text`: avanza las transiciones y vuelve a computar la clausura-épsilon.
3. **Verifica aceptación**: Al agotar el texto, comprueba si el estado final/de aceptación está en el conjunto activo.
4. **Emite la salida**: Escribe `{"matched": matched, "stepsAtMost": 5000}` en stdout.

### Criterios de aceptación

- ✅ Resuelve patrones con retroceso patológico en tiempo lineal sin colapsar.
- ✅ Retorna `stepsAtMost: 5000`.
