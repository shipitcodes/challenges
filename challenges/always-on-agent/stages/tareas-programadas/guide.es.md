## Lo que pasa todos los días

Los seguimientos son plazos de una sola vez que se pone el agente. El otro tipo de timer es la **tarea programada**: algo recurrente con una cadencia conocida, como «prepara el resumen del día cada mañana a las 9» o «revisa el build cada hora». La define la persona, no el agente.

Una tarea programada tiene una trampa que los seguimientos no tienen: **el apagón**. Si la máquina estuvo apagada cinco horas y la tarea es horaria, al volver hay cinco ocurrencias vencidas. Encolarlas todas dispararía cinco ejecuciones seguidas con el mismo propósito: una ráfaga que nadie quiere. La regla de esta etapa es encolar **solo la ocurrencia vencida más reciente** y avanzar la tarea a la siguiente ocurrencia futura.

## El contrato

### `butler schedule add NAME START EVERY`

Crea una tarea con el texto que lee de stdin, que debe ser UTF-8 como el cuerpo de un evento (si no: `error: schedule text must be UTF-8 text` y código 2).

- `NAME`: entre 1 y 64 caracteres de `A-Z a-z 0-9 . _ -`, sin empezar con `-` (tampoco admite `:` ni `@`, que se usan en el id de cada ocurrencia). Si no: `error: invalid identifier: <valor>` y código 2.
- `START`: la primera ocurrencia, con el formato de `BUTLER_NOW`. Si no: `error: invalid time: <valor>` y código 2.
- `EVERY`: un entero positivo sin ceros a la izquierda seguido de una unidad, `m` (minutos), `h` (horas) o `d` (días de 24 horas): `90m`, `2h`, `1d`. Si no: `error: invalid interval: <valor>` y código 2.
- Cualquier otra forma (argumentos de más o de menos, otra suborden que no sea `add`): `error: usage: butler schedule add NAME START EVERY` y código 2.
- Si ya existe una tarea con ese nombre: `error: schedule <NAME> already exists`, código **1**, y la tarea existente no cambia.
- Las comprobaciones van en este orden: forma de los argumentos, `NAME`, `START`, `EVERY`, `BUTLER_NOW`, el texto y, por último, si el nombre ya existe.
- Si todo es válido, la próxima ocurrencia es `START` (aunque ya haya pasado) e imprime `schedule <NAME> next <START>`.

### `butler tick` con tareas

Después de los seguimientos, `tick` revisa las tareas en orden de nombre (byte a byte). Para cada una cuya próxima ocurrencia sea igual o anterior a la hora actual:

1. Calcula la **ocurrencia vencida más reciente**: la última de la serie `próxima, próxima + EVERY, próxima + 2·EVERY...` que no pase de la hora actual.
2. Registra un evento con origen `schedule`, id `<NAME>@<ocurrencia>` (por ejemplo `digest@2026-11-14T09:00:00Z`), el texto de la tarea como cuerpo y la hora actual como llegada. Imprime `queued <evento> schedule <id>` o `duplicate <evento> schedule <id>`.
3. Avanza la próxima ocurrencia a esa ocurrencia más `EVERY`.

Las ocurrencias anteriores a la más reciente se saltan sin dejar rastro. El id incluye la ocurrencia, así que la deduplicación también protege a las tareas: dos `tick` sobre la misma ocurrencia producen un solo evento.

### `butler timers` con tareas

Después de los seguimientos, lista las tareas en orden de nombre:

```text
schedule <NAME> every <EVERY> next <próxima ocurrencia> <texto como cadena JSON>
```

## Ejemplo

```sh
printf 'Check the build' | butler schedule add build 2026-11-14T09:00:00Z 1h
BUTLER_NOW=2026-11-14T13:30:00Z butler tick
butler timers
BUTLER_NOW=2026-11-14T13:59:59Z butler tick
BUTLER_NOW=2026-11-14T14:00:00Z butler tick
butler inbox
```

Salida esperada:

```text
schedule build next 2026-11-14T09:00:00Z
queued e1 schedule build@2026-11-14T13:00:00Z
schedule build every 1h next 2026-11-14T14:00:00Z "Check the build"
queued e2 schedule build@2026-11-14T14:00:00Z
e1 pending schedule build@2026-11-14T13:00:00Z
e2 pending schedule build@2026-11-14T14:00:00Z
```

A las 13:30 vencieron las ocurrencias de las 09:00 a las 13:00, pero solo se encoló la de las 13:00. El modelo recibirá `[e1] schedule build@2026-11-14T13:00:00Z at 2026-11-14T13:30:00Z` seguido del texto.

## Pistas de implementación

- No avances la tarea de `EVERY` en `EVERY` hasta alcanzar la hora actual: calcula cuántos intervalos completos caben con una división entera, `k = (ahora - próxima) // intervalo`, y la ocurrencia es `próxima + k · intervalo`.
- Guarda la próxima ocurrencia como [segundos desde 1970](ref:utc-time "Python: calendar.timegm y time.gmtime · TypeScript: Date.UTC y Date.prototype.toISOString") y el intervalo en segundos; muestra `EVERY` tal como lo escribió la persona.
- En TypeScript, `new Date(segundos * 1000).toISOString()` incluye milisegundos (`.000Z`): quítalos antes de imprimir.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/schedule.sh` y ejecuta `sh harness/run.sh < /tmp/schedule.sh`. Prueba también un intervalo de `90m` con un `tick` a las 12:15: la ocurrencia encolada debe ser la de las 12:00. Después ejecuta `shipcode test`.

## Si una prueba falla

- `no-burst-after-downtime` muestra cinco eventos: encolas todas las ocurrencias vencidas en lugar de la más reciente.
- `tick-enqueues-the-occurrence` encola dos veces la misma ocurrencia: avanza la próxima ocurrencia después de encolar.
- `interval-units` lista las tareas en orden de creación: ordénalas por nombre.
- `followups-before-schedules` encola la tarea antes que el seguimiento: `tick` revisa primero los seguimientos.
- `validates-schedule-arguments` acepta `0h` o `5w`: el intervalo es un entero positivo con unidad `m`, `h` o `d`.

## Criterios de aceptación

- Crea una tarea programada y la lista con su próxima ocurrencia.
- `tick` encola la ocurrencia vencida y avanza a la siguiente.
- Tras un apagón encola solo la ocurrencia más reciente.
- Entiende minutos, horas y días y lista las tareas por nombre.
- Una tarea con inicio futuro no se encola antes de tiempo.
- La ocurrencia se atiende como un evento más.
- `tick` encola primero los seguimientos y después las tareas programadas.
- Rechaza nombres, horas e intervalos no válidos con código 2.
- Rechaza un nombre repetido con código 1 sin cambiar la tarea.
