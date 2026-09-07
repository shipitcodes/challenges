## Simulación de NFA

Ejecuta estados en paralelo para evitar explosión exponencial y reporta el trabajo realizado. Esta etapa añade una capacidad observable al proyecto; conserva las operaciones que ya funcionaban en etapas anteriores.

### Modelo y contrato

El arnés recibe JSON con el patrón y el texto. Los índices son offsets Unicode basados en cero y el motor debe implementar la sintaxis indicada sin usar regex del lenguaje.

Entrada representativa:

```json
{ "op": "nfa-match", "pattern": "(a|aa)*b", "text": "aaaaaaaaaaaaaaaaab" }
```

Salida exacta:

```json
{ "matched": true, "stepsAtMost": 5000 }
```

La salida termina con un salto de línea. Ante una solicitud inválida, deja stdout vacío, escribe un diagnóstico que contenga `error` en stderr y termina con un código distinto de cero.

### Cómo abordarlo

Separa el análisis de la entrada de la lógica central y de la serialización de salida. Define primero las invariantes que implica «simulación de nfa», recorre el ejemplo a mano y prueba los límites antes de optimizar. No sustituyas el mecanismo que enseña esta etapa con una función de biblioteca que ya lo resuelva por completo.

Cuida especialmente entradas vacías, límites de índices o longitudes y datos mal formados. El resultado debe ser determinista: conserva el orden indicado por la solicitud y usa JSON compacto.

### Criterios de aceptación

- La entrada representativa produce exactamente la salida mostrada.
- Las entradas inválidas siguen el contrato de stderr y código de salida.
- Las capacidades de etapas anteriores continúan funcionando.
