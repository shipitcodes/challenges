## Closures y ámbito léxico

Captura el entorno de definición para conservar variables después de salir del bloque. Esta etapa añade una capacidad observable al proyecto; conserva las operaciones que ya funcionaban en etapas anteriores.

### Modelo y contrato

El ejecutable recibe una expresión o programa Lisp por stdin y responde con una representación canónica del valor. Para estas pruebas, una solicitud JSON permite seleccionar operaciones del lector y del evaluador.

Entrada representativa:

```json
{
  "op": "eval",
  "source": "(begin (define make (lambda (x) (lambda (y) (+ x y)))) ((make 3) 4))"
}
```

Salida exacta:

```json
{ "value": 7 }
```

La salida termina con un salto de línea. Ante una solicitud inválida, deja stdout vacío, escribe un diagnóstico que contenga `error` en stderr y termina con un código distinto de cero.

### Cómo abordarlo

Separa el análisis de la entrada de la lógica central y de la serialización de salida. Define primero las invariantes que implica «closures y ámbito léxico», recorre el ejemplo a mano y prueba los límites antes de optimizar. No sustituyas el mecanismo que enseña esta etapa con una función de biblioteca que ya lo resuelva por completo.

Cuida especialmente entradas vacías, límites de índices o longitudes y datos mal formados. El resultado debe ser determinista: conserva el orden indicado por la solicitud y usa JSON compacto.

### Criterios de aceptación

- La entrada representativa produce exactamente la salida mostrada.
- Las entradas inválidas siguen el contrato de stderr y código de salida.
- Las capacidades de etapas anteriores continúan funcionando.
