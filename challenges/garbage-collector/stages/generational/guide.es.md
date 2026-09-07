## Vivero y barrera

Promueve supervivientes y registra referencias de objetos viejos hacia jóvenes. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés modela el heap con objetos JSON, direcciones enteras y referencias explícitas. La salida ordena objetos por dirección para ser determinista.

```json
{
  "op": "minor-gc",
  "young": [
    [1, 1],
    [2, 3]
  ],
  "oldRefs": [[10, 2]],
  "roots": [1]
}
```

produce exactamente:

```json
{ "promoted": [2], "collected": [1], "remembered": [10] }
```

Emite JSON compacto con salto final. Una solicitud inválida deja stdout vacío, escribe `error` en stderr y termina con código distinto de cero.

### Diseño y límites

Separa política, estado mutable y efectos del sistema. Haz explícitos el propietario de cada recurso, el orden de limpieza y las invariantes que deben mantenerse antes y después de la operación. No sustituyas el mecanismo central con una simulación: el fixture controla entradas y tiempo, mientras tu código implementa aislamiento, memoria o sincronización según corresponda.

Prueba límites vacíos, fallos a mitad de operación y limpieza idempotente. Ordena la salida solo en la frontera de presentación.

### Aceptación

- El ejemplo produce la salida exacta.
- No se filtran recursos ni se duplica trabajo.
- Un error deja el sistema en estado coherente.
