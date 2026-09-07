## Compactación medida

Calcula nuevas direcciones, mueve objetos y actualiza todas las referencias. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés modela el heap con objetos JSON, direcciones enteras y referencias explícitas. La salida ordena objetos por dirección para ser determinista.

```json
{
  "op": "compact",
  "objects": [
    { "at": 0, "size": 8, "refs": [24] },
    { "at": 24, "size": 8, "refs": [] }
  ]
}
```

produce exactamente:

```json
{
  "objects": [
    { "at": 0, "size": 8, "refs": [8] },
    { "at": 8, "size": 8, "refs": [] }
  ],
  "movedBytes": 8
}
```

Emite JSON compacto con salto final. Una solicitud inválida deja stdout vacío, escribe `error` en stderr y termina con código distinto de cero.

### Diseño y límites

Separa política, estado mutable y efectos del sistema. Haz explícitos el propietario de cada recurso, el orden de limpieza y las invariantes que deben mantenerse antes y después de la operación. No sustituyas el mecanismo central con una simulación: el fixture controla entradas y tiempo, mientras tu código implementa aislamiento, memoria o sincronización según corresponda.

Prueba límites vacíos, fallos a mitad de operación y limpieza idempotente. Ordena la salida solo en la frontera de presentación.

### Aceptación

- El ejemplo produce la salida exacta.
- No se filtran recursos ni se duplica trabajo.
- Un error deja el sistema en estado coherente.
