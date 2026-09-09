## Planificación y clientes concurrentes

Un servidor HTTP en producción no procesa un cliente a la vez; maneja múltiples conexiones en paralelo mediante un grupo de trabajadores (_worker pool_) limitando la concurrencia máxima para proteger los recursos del sistema.

### Modelo mental: Simulación de un Worker Pool

Imagina un servidor con `limit = 2` trabajadores y tres tareas que tardan `[3, 1, 1]` unidades de tiempo:

1. Al tiempo $t=0$: El trabajador 1 toma la tarea 0 (tarda 3). El trabajador 2 toma la tarea 1 (tarda 1). El orden de inicio es `[0, 1]`.
2. Al tiempo $t=1$: La tarea 1 finaliza (primer finalizador). El trabajador 2 queda libre y toma la tarea 2 (tarda 1). El orden de inicio se completa en `[0, 1, 2]`.
3. Al tiempo $t=2$: La tarea 2 finaliza (segundo finalizador).
4. Al tiempo $t=3$: La tarea 0 finaliza (tercer finalizador). Orden de finalización: `[1, 2, 0]`.
5. El número máximo de clientes activos simultáneamente fue 2.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "schedule"`, el límite de concurrencia `limit` y la lista de duraciones de cada tarea `durations`. Simular el orden de inicio, de finalización y la concurrencia máxima real.

#### Formato de Entrada

```json
{
  "op": "schedule",
  "limit": 2,
  "durations": [3, 1, 1]
}
```

#### Formato de Salida

```json
{
  "startOrder": [0, 1, 2],
  "finishOrder": [1, 2, 0],
  "maxActive": 2
}
```

### Qué debes hacer paso a paso

1. **Validación de parámetros**:
   - `limit` debe ser un entero estrictamente mayor que 0.
   - Cada valor en `durations` debe ser mayor que 0.
   - Si `limit <= 0`, si alguna duración es negativa o cero, o si la entrada es inválida, escribe `error` en stderr y sal con código 1.
2. **Algoritmo de simulación**:
   - Tareas disponibles: lista de índices `0, 1, ..., durations.length - 1`.
   - `startOrder`: Arreglo donde registrarás el orden en que se asigna cada tarea (normalmente `0, 1, 2, ...` según haya trabajadores disponibles).
   - Registra el estado de los trabajadores activos con su `{ id, finishTime }`.
   - Avanza el reloj virtual: cuando un trabajador termine, agrega su `id` a `finishOrder` y, si quedan tareas pendientes en la cola, asígnala inmediatamente a ese trabajador registrando su tiempo de finalización.
   - Si varios trabajadores terminan al mismo tiempo, desempata por el `id` de tarea menor.
   - `maxActive` es el máximo número de tareas activas concurrentemente durante la simulación (`Math.min(limit, durations.length)`).
3. **Emite la salida**: Escribe el JSON con `startOrder`, `finishOrder` y `maxActive` en stdout.

### Criterios de aceptación

- ✅ Simula fielmente el orden de finalización según las duraciones.
- ✅ Respeta el límite máximo de trabajadores concurrentes.
- ✅ Rechaza límites o duraciones menores o iguales a cero con código 1 y `error` en stderr.
