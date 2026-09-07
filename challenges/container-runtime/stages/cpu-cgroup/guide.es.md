## Límite de CPU

Convierte una cuota relativa en cpu.max y define el comportamiento al agotarla. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés recibe una descripción JSON del proceso y devuelve un plan de syscalls, montajes y límites. La ejecución privilegiada real queda fuera del runner, pero el plan debe corresponder a Linux.

```json
{
  "op": "cpu-limit",
  "name": "demo",
  "pid": 42,
  "quota": 0.5,
  "periodUs": 100000
}
```

produce exactamente:

```json
{
  "writes": [
    ["demo/cpu.max", "50000 100000"],
    ["demo/cgroup.procs", "42"]
  ]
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
