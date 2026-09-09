## Variables de Condición y Notificaciones (Wait / Notify)

Cuando la cola está vacía, los hilos de trabajo no deben hacer espera activa (_busy waiting_ consumiendo 100% de CPU), sino suspenderse en una **Variable de Condición (Condition Variable)** hasta que un productor encole nuevas tareas.

### Modelo mental: Plan de despertar proporcional

Si hay `waiting` hilos durmiendo en la variable de condición y se agregan `enqueued` nuevas tareas:

- **Hilos a despertar (`notify`)**: Solo se despiertan tantos hilos como tareas nuevas haya disponibles:
  `notify = Math.min(waiting, enqueued)`
- **Hilos listos para ejecutar (`runnable`)**: Igual al número de hilos despertados (`notify`).
- **Hilos que siguen durmiendo (`stillWaiting`)**:
  `stillWaiting = waiting - notify`

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "wake-plan"`, `waiting` y `enqueued`. Calcular el plan de despertar óptimo.

#### Formato de Entrada

```json
{
  "op": "wake-plan",
  "waiting": 3,
  "enqueued": 2
}
```

#### Formato de Salida

```json
{
  "notify": 2,
  "runnable": 2,
  "stillWaiting": 1
}
```

### Qué debes hacer paso a paso

1. **Calcula los hilos a notificar**:
   - `notify = Math.min(waiting, enqueued)`.
2. **Calcula hilos en ejecución y en espera**:
   - `runnable = notify`.
   - `stillWaiting = waiting - notify`.
3. **Emite la salida**: Escribe `{"notify": notify, "runnable": runnable, "stillWaiting": stillWaiting}` en stdout.

### Criterios de aceptación

- ✅ Evita el fenómeno de estampida (_thundering herd_) despertando solo los hilos necesarios.
- ✅ Conserva el remanente en estado de espera.
