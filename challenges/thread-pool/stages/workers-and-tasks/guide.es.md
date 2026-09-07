## Trabajadores y tareas

Ejecuta tareas en varios workers y devuelve cada resultado una sola vez. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés recibe tareas puras con duración y resultado simulados. Debes usar hilos reales en la implementación, pero la salida se ordena por id para eliminar variaciones del scheduler.

```json
{
  "op": "run",
  "workers": 2,
  "tasks": [
    [0, 2, 4],
    [1, 3, 9]
  ]
}
```

produce exactamente:

```json
{
  "results": [
    [0, 4],
    [1, 9]
  ],
  "executedOnce": true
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
