## No repetirse

Un asistente que te dice tres veces que tienes dentista a las 17:00 deja de ser útil. Cada ejecución empieza sin recuerdos, así que el agente no sabe qué te dijo en la anterior. El artículo propone guardar los **mensajes pasados** como un tipo más de memoria: lo que ya se le dijo a la persona, cargado en cada ejecución.

No hace falta un archivo nuevo: la bandeja de salida ya es el registro de lo que el agente decidió decirle a la persona. En esta etapa el worker carga los últimos mensajes de la bandeja de salida en el prompt de sistema.

## El contrato

- `BUTLER_RECENT_MESSAGES` dice cuántos mensajes cargar. Si falta o está vacío vale `5`. Debe estar formado solo por dígitos; `0` es válido y desactiva la sección. Cualquier otro valor: `error: BUTLER_RECENT_MESSAGES must be a non-negative integer`, código 2 y ninguna petición.
- Al armar el prompt de sistema, toma los últimos `N` mensajes de la bandeja de salida, por número, sin importar su estado. Si hay alguno, agrega al final, después de las secciones de memoria, una línea vacía y la sección:

  ```text
  ## Already told the person
  - 2026-11-14T09:00:00Z "Dentist at 17:00."
  - 2026-11-14T09:05:00Z "Ana sent the invoice."
  ```

- Cada línea es `- <hora> <texto>`, del más antiguo al más reciente. La hora es la de la ejecución que confirmó el mensaje (guárdala en la bandeja de salida al confirmar) y el texto va como cadena JSON, igual que en `butler outbox`.
- El prompt se arma **una vez al empezar la ejecución**: los mensajes que la ejecución en curso envía no aparecen en sus propias peticiones, sino en la ejecución siguiente.

## Ejemplo

```sh
printf 'Hi' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
printf 'Anything else?' | butler ingest chat m2
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
BUTLER_NOW=2026-11-14T09:10:00Z butler work
model-requests system 3
```

Salida esperada:

```text
queued e1
run s1 e1: sent m1
queued e2
run s2 e2: nothing to send
request 3: system prompt
  You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
  Current time: 2026-11-14T09:10:00Z

  ## Already told the person
  - 2026-11-14T09:00:00Z "Dentist at 17:00."
```

`model-requests system N` muestra el prompt de sistema con dos espacios al inicio de cada línea no vacía; tu prompt no lleva esos espacios.

## Pistas de implementación

- Si un mensaje de la bandeja de salida guarda la hora en que se confirmó, la sección es una lista de los últimos `N` registros: no necesitas ningún archivo extra.
- Cuidado con `N` mayor que el número de mensajes: toma los que haya.
- Escapa el texto con tu codificador JSON: un mensaje con comillas o saltos de línea debe ocupar una sola línea de la sección.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/recent.sh` y ejecuta `sh harness/run.sh < /tmp/recent.sh`. Antepón `BUTLER_RECENT_MESSAGES=0` al segundo `butler work` y comprueba que la sección desaparece. Después ejecuta `shipcode test`.

## Si una prueba falla

- `lists-messages-already-sent` muestra la hora de la segunda ejecución: guarda la hora en que se confirmó cada mensaje.
- `keeps-only-the-last-n` muestra `one`: toma los últimos `N`, no los primeros.
- `comes-after-memory` muestra la sección antes del índice: va al final del prompt.
- `built-once-per-run` muestra la sección en la petición 2: no reconstruyas el prompt entre peticiones de la misma ejecución.
- `zero-disables-the-section` muestra un encabezado vacío: con `0` o sin mensajes, omite la sección completa.

## Criterios de aceptación

- Carga los mensajes ya enviados en el prompt de sistema.
- Con `BUTLER_RECENT_MESSAGES=2` muestra solo los dos más recientes.
- Por omisión muestra los cinco mensajes más recientes.
- Con `BUTLER_RECENT_MESSAGES=0` no hay sección.
- La sección va después de la memoria y escapa el texto como JSON.
- El prompt se arma una vez por ejecución: no cambia entre sus peticiones.
- Rechaza un `BUTLER_RECENT_MESSAGES` no válido con código 2.
