## Apagado ordenado

Deja de aceptar trabajo, drena la cola y une todos los workers. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés recibe tareas puras con duración y resultado simulados. Debes usar hilos reales en la implementación, pero la salida se ordena por id para eliminar variaciones del scheduler.

```json
{ "op": "shutdown", "queued": [1, 2], "running": [0] }
```

produce exactamente:

```json
{
  "order": [
    "stop-accepting",
    "finish:0",
    "finish:1",
    "finish:2",
    "join-workers"
  ],
  "lost": []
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
