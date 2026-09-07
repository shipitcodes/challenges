## Robo de trabajo y métricas

Usa colas locales, roba del extremo opuesto y reporta contención comparable. Conserva las capacidades anteriores y usa el fixture solo para hacer determinista la observación.

### Contrato

El arnés recibe tareas puras con duración y resultado simulados. Debes usar hilos reales en la implementación, pero la salida se ordena por id para eliminar variaciones del scheduler.

```json
{ "op": "rebalance", "queues": [[0, 1, 2], [], [3]], "idleWorker": 1 }
```

produce exactamente:

```json
{ "stealFrom": 0, "task": 0, "queueSizes": [2, 1, 1] }
```

Emite JSON compacto con salto final. Una solicitud inválida deja stdout vacío, escribe `error` en stderr y termina con código distinto de cero.

### Diseño y límites

Separa política, estado mutable y efectos del sistema. Haz explícitos el propietario de cada recurso, el orden de limpieza y las invariantes que deben mantenerse antes y después de la operación. No sustituyas el mecanismo central con una simulación: el fixture controla entradas y tiempo, mientras tu código implementa aislamiento, memoria o sincronización según corresponda.

Prueba límites vacíos, fallos a mitad de operación y limpieza idempotente. Ordena la salida solo en la frontera de presentación.

### Aceptación

- El ejemplo produce la salida exacta.
- No se filtran recursos ni se duplica trabajo.
- Un error deja el sistema en estado coherente.
