## El tiempo también es un evento

Tu agente ya reacciona a lo que llega. Pero mucho del trabajo de un asistente es **volver a mirar más tarde**: «Ana dijo que mandaría la factura pronto; revisa a las 10 si ya llegó». Nadie va a escribirle al agente a las 10. Él mismo tiene que dejarse un recordatorio.

El artículo llama a esto un **seguimiento** (_follow-up_): un plazo que el agente se pone a sí mismo. La regla importante es dónde vive y quién lo dispara:

- Los timers viven en **su propio almacén** durable, separado de la bandeja.
- Un **scheduler** revisa los timers y, por cada uno vencido, **agrega un evento a la bandeja**. Nunca llama al modelo ni arranca una ejecución: eso sigue siendo trabajo exclusivo del worker.

Así hay una sola puerta de entrada al agente (la bandeja) y todo lo que ya construiste sigue valiendo: deduplicación, lotes, un solo worker y recuperación tras caídas.

```mermaid
---
title: Un seguimiento, de principio a fin
---
sequenceDiagram
  participant W as butler work
  participant T as Timers
  participant S as butler tick
  participant I as Bandeja
  W->>T: set_followup guarda f1 al terminar la ejecución
  S->>T: ¿algo vencido a las 10:00?
  S->>I: evento timer f1
  S->>T: f1 queda done
  W->>I: toma el evento en una ejecución nueva
```

## El contrato

### La herramienta `set_followup`

Declárala junto a `send_message`:

```json
{
  "type": "function",
  "function": {
    "name": "set_followup",
    "description": "Wake up later to check on something. The scheduler turns the follow-up into an event at that time.",
    "parameters": {
      "type": "object",
      "properties": {
        "at": {
          "type": "string",
          "description": "When to wake up, as an ISO 8601 UTC time like 2026-11-14T10:00:00Z"
        },
        "note": {
          "type": "string",
          "description": "What to check when the follow-up fires"
        }
      },
      "required": ["at", "note"]
    }
  }
}
```

- Primero valida los argumentos como en cualquier herramienta: objeto JSON, `at` y `note` cadenas.
- `at` debe tener el formato de `BUTLER_NOW`; si no, `error: invalid arguments: at must be an ISO 8601 UTC time`.
- `at` debe ser **posterior** a la hora de la ejecución; si es igual o anterior, `error: at must be in the future`.
- Si todo es válido, reserva el siguiente id de seguimiento (`f1`, `f2`... tras los ya guardados) y devuelve `Follow-up <id> set for <at>`.
- Como los mensajes, los seguimientos se guardan **al terminar bien la ejecución**. Una ejecución que falla o se interrumpe no deja seguimientos.

### `butler timers`

Lista los seguimientos en orden de número: `<id> <estado> <at> <nota>`, con el estado `pending` o `done` y la nota codificada como cadena JSON, igual que el texto en `butler outbox`. No acepta argumentos.

### `butler tick`

El scheduler. No acepta argumentos y usa la hora `BUTLER_NOW`:

1. Toma los seguimientos `pending` con `at` igual o anterior a la hora actual, ordenados por `at` y, a igual hora, por número.
2. Para cada uno, registra un evento con origen `timer`, id igual al del seguimiento (`f1`), cuerpo igual a la nota y hora de llegada igual a la hora actual, con la misma deduplicación de `butler ingest`. Imprime `queued <evento> timer <seguimiento>`, o `duplicate <evento> timer <seguimiento>` si el evento ya existía.
3. Marca el seguimiento como `done`.

Si nada venció, no imprime nada. `tick` nunca llama al modelo. Los eventos `timer` son eventos como cualquier otro: forman lotes por su origen y abren una sesión nueva.

La deduplicación hace que `tick` sea seguro de repetir: si muriera entre registrar el evento y marcar el seguimiento, el siguiente `tick` encontraría el evento y solo marcaría el seguimiento.

## Ejemplo

```sh
printf 'Ana: I will send the invoice soon.' | butler ingest email e-81
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"set_followup","arguments":"{\"at\":\"2026-11-14T10:00:00Z\",\"note\":\"Check whether Ana replied about the invoice\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
BUTLER_NOW=2026-11-14T09:59:59Z butler tick
BUTLER_NOW=2026-11-14T10:00:00Z butler tick
butler timers
butler inbox
```

Salida esperada:

```text
queued e1
run s1 e1: nothing to send
queued e2 timer f1
f1 done 2026-11-14T10:00:00Z "Check whether Ana replied about the invoice"
e1 done email e-81
e2 pending timer f1
```

El primer `tick` no imprimió nada: a las 09:59:59 el seguimiento no había vencido. Cuando el worker atienda `e2`, el modelo recibirá `[e2] timer f1 at 2026-11-14T10:00:00Z` seguido de la nota.

## Pistas de implementación

- Reutiliza la validación de `BUTLER_NOW` para `at` y compara horas como segundos desde 1970.
- Un archivo por seguimiento (por ejemplo `timers/f1.json`) funciona igual que la bandeja.
- La función que registra un evento en `butler ingest` es la misma que necesita `tick`: sepárala del código que lee argumentos y stdin.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/followup.sh` y ejecuta `sh harness/run.sh < /tmp/followup.sh`. Agrega al final un `model-reply` y `BUTLER_NOW=2026-11-14T10:00:05Z butler work` para ver la ejecución del seguimiento. Después ejecuta `shipcode test`.

## Si una prueba falla

- `sets-a-followup` no lista `f1`: guarda los seguimientos al confirmar la ejecución.
- `tick-enqueues-due-followups` encola a las 09:59:59: compara con «igual o anterior», no con «anterior a la hora más un margen».
- `tick-enqueues-due-followups` muestra una petición 3: `tick` no debe llamar al modelo.
- `rejects-past-or-invalid-times` acepta `2026-11-14T09:00:00Z`: la hora de la ejecución no está en el futuro.
- `due-followups-in-time-order` encola `f1` antes que `f2`: ordena por `at`, no por número.
- `followups-commit-with-the-run` lista un seguimiento: una ejecución fallida no confirma nada.

## Criterios de aceptación

- Declara `set_followup` con su JSON Schema.
- Guarda el seguimiento al terminar la ejecución y lo lista.
- `tick` encola los seguimientos vencidos sin llamar al modelo.
- El evento del seguimiento se atiende en una ejecución nueva.
- Responde con error a horas pasadas, actuales o mal escritas.
- Encola los vencidos por hora y los atiende en un solo lote.
- Un seguimiento de una ejecución fallida no se guarda.
- `tick` sin nada vencido no imprime nada.
