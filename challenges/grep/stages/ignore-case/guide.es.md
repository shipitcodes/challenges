## Mayúsculas y minúsculas

Implementa comparación sin distinguir mayúsculas con una bandera explícita. Esta etapa añade una capacidad observable al proyecto; conserva las operaciones que ya funcionaban en etapas anteriores.

### Modelo y contrato

El arnés recibe una solicitud JSON por stdin y devuelve una respuesta JSON compacta. La solicitud modela argumentos, archivos y texto sin depender del sistema de archivos del runner.

Entrada representativa:

```json
{ "op": "search", "pattern": "error", "text": "OK\nError 42\n", "flags": ["i"] }
```

Salida exacta:

```json
{ "matches": ["Error 42"], "exit": 0 }
```

La salida termina con un salto de línea. Ante una solicitud inválida, deja stdout vacío, escribe un diagnóstico que contenga `error` en stderr y termina con un código distinto de cero.

### Cómo abordarlo

Separa el análisis de la entrada de la lógica central y de la serialización de salida. Define primero las invariantes que implica «mayúsculas y minúsculas», recorre el ejemplo a mano y prueba los límites antes de optimizar. No sustituyas el mecanismo que enseña esta etapa con una función de biblioteca que ya lo resuelva por completo.

Cuida especialmente entradas vacías, límites de índices o longitudes y datos mal formados. El resultado debe ser determinista: conserva el orden indicado por la solicitud y usa JSON compacto.

### Criterios de aceptación

- La entrada representativa produce exactamente la salida mostrada.
- Las entradas inválidas siguen el contrato de stderr y código de salida.
- Las capacidades de etapas anteriores continúan funcionando.
