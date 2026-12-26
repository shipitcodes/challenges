## Un agente que trabaja cuando no estás

En «Construye tu propio agente de código» programaste el ciclo de un agente: enviar la conversación al modelo, ejecutar las herramientas que pide y repetir hasta la respuesta final. Ese agente trabaja mientras lo miras. Un **agente siempre activo** trabaja cuando no estás: atiende un webhook, revisa al día siguiente si alguien contestó un correo o te prepara el resumen de la mañana.

El nombre engaña. Ese agente no está encendido todo el tiempo: casi siempre duerme y no gasta tokens. Despierta para una **ejecución** (_run_) breve cuando llega un evento, usa el mismo ciclo de siempre y deja escrito lo que la siguiente ejecución necesita saber. Lo nuevo de este proyecto es todo lo que rodea al ciclo: el [artículo de Anthropic sobre agentes siempre activos](https://claude.com/es/resources/articles/building-always-on-agents "Describe las cinco piezas que rodean al ciclo del agente: bandeja de eventos, timers, memoria, permisos y bandeja de salida") lo descompone en cinco piezas, y cada milestone de este proyecto construye una o dos.

```mermaid
---
title: El ciclo de un agente siempre activo
---
flowchart LR
  sources["Mensajes, webhooks y timers"] --> ingest["butler ingest"]
  ingest --> inbox[("Bandeja de eventos")]
  tick["butler tick"] --> inbox
  inbox --> work["butler work: ejecución breve"]
  work <--> model["Modelo (Chat Completions)"]
  work <--> memory[("Memoria")]
  work --> outbox[("Bandeja de salida")]
  outbox --> dispatch["butler dispatch"]
  dispatch --> person["La persona"]
```

Vas a construir `butler`, una CLI cuyas órdenes son esas piezas. Ninguna es un proceso que se queda corriendo: cada orden hace su trabajo y termina. En producción las lanzaría un webhook o `cron`; en las pruebas, un script las llama una por una.

## Tu primera pieza: la bandeja de eventos

Si cada fuente (el chat, GitHub, un timer) llamara al agente directamente, dos eventos simultáneos lanzarían dos ejecuciones que compiten entre sí, y una caída a mitad de camino perdería el evento. La solución es una **bandeja de eventos durable**: quien recibe el evento solo lo guarda y responde de inmediato, y otro proceso, el worker, lo atiende después. Si el worker cae, el evento sigue en disco.

En esta etapa escribes el lado que recibe: `butler ingest` guarda el evento y `butler inbox` muestra la bandeja.

## Cómo se ejecutan las pruebas

1. La plantilla está incompleta a propósito: imprime `error: implementa butler...` y termina con código 1, así que todas las pruebas fallan al principio.
2. Cada prueba envía por stdin un escenario: un script de shell POSIX. `harness/run.sh` lo ejecuta en un directorio temporal vacío, con tu programa en el `PATH` como `butler`, y compara la salida estándar completa, el código de salida y, a veces, un fragmento de stderr.
3. El arnés exporta `BUTLER_HOME`, el directorio donde `butler` guarda todo su estado, y `BUTLER_NOW=2026-11-14T09:00:00Z`, la hora que tu programa debe usar. Los escenarios cambian la hora poniendo `BUTLER_NOW=...` delante de una orden.
4. Usa solo la biblioteca estándar de tu lenguaje: [JSON](ref:json "Python: módulo json · TypeScript: JSON.parse y JSON.stringify"), [archivos](ref:fs "Python: os y os.path · TypeScript: node:fs") y [stdin](ref:stdin "Python: sys.stdin.buffer · TypeScript: fs.readFileSync(0)"). No agregues dependencias de ejecución.

## El contrato de esta etapa

### `butler ingest SOURCE ID`

Lee de stdin el cuerpo del evento, completo y tal cual, y lo guarda como evento **pendiente**.

- `SOURCE` es el origen (`chat`, `github`, `email`) e `ID` es el id que le dio ese origen (`m1`, `4521`).
- Ambos deben tener entre 1 y 64 caracteres, todos del conjunto `A-Z a-z 0-9 . _ : @ -`, y no pueden empezar con `-` (se confundirían con una opción). Si no, escribe `error: invalid identifier: <valor>` en stderr y termina con código **2**.
- El cuerpo puede estar vacío. Debe ser texto UTF-8 válido; si no lo es, escribe `error: event body must be UTF-8 text` y termina con código 2.
- Si todo es válido, el evento recibe el id `e1`, `e2`, `e3`... en orden de llegada, guarda la hora `BUTLER_NOW` en que llegó, y `butler` imprime `queued <id>` y termina con 0.
- **Deduplicación:** si ya existe un evento con el mismo `SOURCE` y el mismo `ID`, no guardes nada: imprime `duplicate <id del existente>` y termina con 0, aunque el cuerpo sea distinto. Los webhooks reales reenvían el mismo evento cuando no reciben respuesta a tiempo; deduplicar hace que reintentar sea inofensivo.
- Cualquier otra forma de llamarlo (sin `ID`, con un argumento de más) es un error de uso: `error: usage: butler ingest SOURCE ID [--thread KEY]` y código 2. La opción `--thread` llega en la etapa _Sesiones_; por ahora también es un error de uso.

### `butler inbox`

Imprime un evento por línea, ordenados por número: `<id> <estado> <SOURCE> <ID>`. En esta etapa el estado siempre es `pending`. Una bandeja vacía no imprime nada. No acepta argumentos.

### Reglas para todas las órdenes

- `BUTLER_HOME` es el directorio del estado. Si falta o está vacío, usa `$HOME/.butler`. Créalo si no existe. El formato de lo que guardes adentro es decisión tuya: las pruebas solo lo observan a través de `butler`.
- `BUTLER_NOW` fija la hora. Si falta o está vacío, usa el reloj real en UTC (sin fracciones de segundo). Si tiene otro valor, debe ser una fecha y hora UTC válidas con la forma exacta `AAAA-MM-DDTHH:MM:SSZ`, con año 1970 o posterior: `2026-11-14T09:00:00Z` sí, `2026-02-30T09:00:00Z`, `2026-11-14 09:00:00` y `2026-11-14T09:00:00+01:00` no. Si no es válido, toda orden escribe `error: BUTLER_NOW must be an ISO 8601 UTC time like 2026-11-14T09:00:00Z` y termina con 2 sin hacer nada.
- Valida en este orden: primero los argumentos, después el entorno (`BUTLER_NOW` y las variables que agregue cada etapa) y por último lo que leas de stdin.
- Las órdenes que no aceptan argumentos (`inbox` y, más adelante, `work`, `outbox`, `tick`, `timers` y `dispatch`) rechazan cualquiera con `error: usage: butler <orden>` (por ejemplo `error: usage: butler inbox`) y código 2.
- Sin orden o con una orden desconocida: `error: usage: butler <command> [args]` y código 2.
- Los errores se escriben en stderr en una sola línea que empieza con `error:`. Nunca dejes escapar una excepción sin capturar.

## Ejemplo

```sh
printf 'Hi' | butler ingest chat m1
printf '{"action":"opened"}' | butler ingest github 4521
printf 'Hi again' | butler ingest chat m1
printf 'Same id, other source' | butler ingest github m1
butler inbox
```

Salida esperada:

```text
queued e1
queued e2
duplicate e1
queued e3
e1 pending chat m1
e2 pending github 4521
e3 pending github m1
```

## Pistas de implementación

- Un diseño simple y robusto es **un archivo JSON por evento** dentro de `BUTLER_HOME/inbox/`. Más adelante un worker cambiará el estado de un evento mientras `ingest` agrega otros: con un archivo por evento, ninguno sobrescribe el trabajo del otro.
- Para que dos procesos nunca reciban el mismo número, crea el archivo del evento con [creación exclusiva](ref:exclusive-create "Python: os.open con O_CREAT | O_EXCL · TypeScript: fs.openSync con la bandera 'wx'"): si el archivo ya existe, la llamada falla y pruebas con el número siguiente.
- Cuando reescribas un archivo, escribe primero uno temporal y después [renómbralo](ref:rename "Python: os.replace · TypeScript: fs.renameSync") sobre el original. El renombrado es atómico: quien lea verá la versión vieja o la nueva, nunca un archivo a medias.
- Lee stdin como bytes y decodifícalo como UTF-8 estricto: así detectas el cuerpo inválido. En TypeScript usa `new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })`: sin `ignoreBOM`, el decodificador quita en silencio un BOM inicial y el cuerpo ya no se guarda tal cual.
- Para validar `BUTLER_NOW` no basta una expresión regular: comprueba también los rangos y los días de cada mes, incluidos los años bisiestos. Te conviene guardar las horas como segundos desde 1970, porque en etapas siguientes vas a sumar y comparar horas.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/ingest.sh` y ejecuta `sh harness/run.sh < /tmp/ingest.sh`. También puedes llamar a tu programa directamente con un directorio desechable:

```sh
export BUTLER_HOME=/tmp/butler-demo
printf 'Hi' | python3 main.py ingest chat m1
python3 main.py inbox
```

En TypeScript usa `bun src/index.ts` en lugar de `python3 main.py`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `drops-duplicates-by-source-id` muestra `queued e3` en la tercera línea: comparas solo el `ID`; la clave es la pareja origen e id.
- `keeps-events-between-processes` falla: la bandeja no está en disco, o un cuerpo vacío no se registra.
- `honors-butler-home` muestra los dos eventos en la misma bandeja: no lees `BUTLER_HOME` en cada ejecución.
- `rejects-bad-usage` muestra eventos en la bandeja: valida los argumentos antes de escribir nada.
- `rejects-invalid-clock` acepta el 30 de febrero: valida los días de cada mes.
- `rejects-non-utf8-body` muestra un traceback: decodifica dentro de un `try`.

## Criterios de aceptación

- Registra un evento y lo muestra pendiente en la bandeja.
- Numera los eventos `e1`, `e2`, `e3` en orden de llegada.
- Descarta un evento repetido por origen e id, aunque cambie el cuerpo.
- Conserva los eventos entre procesos, también con cuerpo vacío.
- Guarda el estado en `BUTLER_HOME` y, si falta, en `$HOME/.butler`.
- Una bandeja vacía no imprime nada.
- Rechaza argumentos de más o de menos con código 2 sin registrar nada.
- Rechaza orígenes e ids vacíos, con caracteres no permitidos o que empiezan con guion.
- Rechaza un `BUTLER_NOW` que no es una hora UTC válida.
- Rechaza un cuerpo que no es texto UTF-8.
- Rechaza órdenes desconocidas o ausentes con código 2.
