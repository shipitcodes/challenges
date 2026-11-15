## Cerrar el ciclo

Tu agente ya habla con el modelo, declara herramientas y despacha cualquier número de llamadas por turno. Falta lo que lo convierte en un agente autónomo: **repetir** la ronda tantas veces como el modelo necesite y **detenerse de forma segura** si nunca termina. Es el ciclo ReAct completo: razonar, actuar, observar y volver a empezar.

Una tarea real suele tomar varios turnos: leer el archivo, parchearlo, volver a leerlo para verificar y, al final, responder con un resumen.

```mermaid
---
title: El ciclo del agente
---
flowchart TD
  start(["agent tarea"]) --> req["Petición N al modelo con todo el historial"]
  req --> calls{"¿La respuesta trae tool_calls?"}
  calls -- no --> final["Imprime content y termina con 0"]
  calls -- sí --> run["Ejecuta cada llamada y añade los resultados"]
  run --> limit{"¿N es igual a AGENT_MAX_STEPS?"}
  limit -- no --> req
  limit -- sí --> stop["error: step limit reached y termina con 1"]
```

## El contrato del ciclo

- Un **paso** es una petición al modelo. Tu agente hace como máximo `AGENT_MAX_STEPS` peticiones por tarea.
- `AGENT_MAX_STEPS` sin definir o vacío vale `10`. Si tiene otro valor, debe estar formado solo por dígitos y ser al menos 1 (`3`, `25`). Cualquier otro valor (`0`, `-1`, `three`, `2.5`) es un error de uso: escribe `error: AGENT_MAX_STEPS must be a positive integer` en stderr, no hagas ninguna petición y termina con código **2**. Valídalo junto con los argumentos, antes de la primera petición.
- Cada petición lleva el historial completo: `system`, `user` y, por cada turno anterior, el mensaje del asistente seguido de sus mensajes `tool`.
- Si la respuesta trae texto sin `tool_calls`, es la respuesta final: se imprime y el agente termina con 0, aunque sea en el último paso permitido.
- Si la respuesta a la petición número `AGENT_MAX_STEPS` todavía trae `tool_calls`, ejecútalas como en cualquier turno (sus cambios en los archivos se conservan), **no** hagas otra petición, escribe `error: step limit reached (<N>) without a final answer` en stderr y termina con código **1** sin escribir en stdout.
- Un error HTTP, de red o de respuesta inválida en cualquier paso termina con 1 como en la primera etapa. Los cambios de los turnos anteriores **no** se deshacen.

## Ejemplo completo

```sh
printf 'def add(a, b):\n    return a - b\n\n\ndef multiply(a, b):\n    return a * b\n' > calc.py
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Let me look at calc.py.","tool_calls":[{"id":"call_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"calc.py\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_2","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"calc.py\",\"old_str\":\"    return a - b\",\"new_str\":\"    return a + b\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_3","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"calc.py\",\"start_line\":1,\"end_line\":2}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Fixed add() in calc.py: it now returns a + b."},"finish_reason":"stop"}]}
JSON
agent "add() in calc.py subtracts instead of adding. Fix it."
cat calc.py
model-requests messages 4
```

Salida esperada (con el mensaje `system` abreviado):

```text
Fixed add() in calc.py: it now returns a + b.
def add(a, b):
    return a + b


def multiply(a, b):
    return a * b
request 4: 8 messages
  {"role":"system","content":"You are a coding agent. …"}
  {"role":"user","content":"add() in calc.py subtracts instead of adding. Fix it."}
  {"role":"assistant","content":"Let me look at calc.py.","tool_calls":[{"id":"call_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"calc.py\"}"}}]}
  {"role":"tool","tool_call_id":"call_1","content":"1: def add(a, b):\n2:     return a - b\n3: \n4: \n5: def multiply(a, b):\n6:     return a * b\n"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_2","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"calc.py\",\"old_str\":\"    return a - b\",\"new_str\":\"    return a + b\"}"}}]}
  {"role":"tool","tool_call_id":"call_2","content":"File patched: calc.py"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_3","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"calc.py\",\"start_line\":1,\"end_line\":2}"}}]}
  {"role":"tool","tool_call_id":"call_3","content":"1: def add(a, b):\n2:     return a + b\n"}
```

Con `AGENT_MAX_STEPS=2` y un modelo que pide herramientas en los dos turnos, el agente ejecuta las llamadas del segundo turno, no hace una tercera petición (`model-requests messages 3` imprime `request 3: not received`) y termina con `error: step limit reached (2) without a final answer`.

## Pistas de implementación

- Si en etapas anteriores atendiste una sola ronda, conviértela en un ciclo con un contador de peticiones. El cuerpo del ciclo es el que ya tienes: pedir, revisar `tool_calls`, despachar y ampliar el historial.
- Lee y valida `AGENT_MAX_STEPS` como cadena: comprobar que todos sus caracteres son dígitos evita que `int("-1")` o `Number("2.5")` se cuelen.
- Que el historial sea una sola lista que crece facilita enviar siempre la conversación completa.
- Una traza en stderr por paso (`[step 2] patch_file calc.py`) te ayudará a entender a un modelo real; no cambia la salida de las pruebas.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/loop.sh` y ejecuta `sh harness/run.sh < /tmp/loop.sh`. Para el límite, antepón `AGENT_MAX_STEPS=2` a `agent`, añade `|| echo "exit=$?"` y revisa stderr. Después ejecuta `shipcode test`: corre las pruebas de todas las etapas.

## Pruébalo con un modelo real

Con todas las pruebas en verde tienes un agente de código funcional. Pruébalo con OpenRouter en una carpeta desechable (cada petición consume créditos de tu cuenta):

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
mkdir -p /tmp/demo && cd /tmp/demo
printf 'def add(a, b):\n    return a - b\n' > calc.py
python3 /ruta/a/tu/proyecto/main.py "La función add de calc.py resta. Corrígela."
```

En TypeScript usa `node /ruta/a/tu/proyecto/src/index.ts`. Elige con `OPENROUTER_MODEL` un modelo que admita herramientas (el [catálogo](https://openrouter.ai/models "Filtra los modelos por soporte de tools") lo indica). Si el modelo da vueltas, `AGENT_MAX_STEPS` lo detiene.

Ideas para seguir: una herramienta `list_files` para que el modelo descubra el proyecto, una herramienta para ejecutar pruebas con confirmación de la persona, reintentos con espera ante HTTP 429, o resolver rutas reales para que un enlace simbólico no saque al agente del workspace.

## Si una prueba falla

- `request 11: not received` no aparece: el límite por omisión no es 10, o no cuentas peticiones.
- `stops-at-step-limit` muestra `request 3`: hiciste una petición después de alcanzar el límite.
- `stops-at-step-limit` no muestra `step 2`: no ejecutaste las llamadas del último turno permitido.
- `answers-within-limit-of-one` falla en la primera línea: con límite 1, una respuesta directa es válida.
- `rejects-invalid-step-limit` muestra peticiones o `exit=1`: valida `AGENT_MAX_STEPS` antes de llamar al modelo y usa el código 2.
- `keeps-changes-after-http-error` no muestra `# Draft`: no deshagas los cambios ni escribas los archivos al final.

## Criterios de aceptación

- Encadena varias rondas de herramientas con el historial completo hasta la respuesta final.
- Combina escritura, parche y varias llamadas por turno para completar una tarea.
- Con `AGENT_MAX_STEPS=2` ejecuta el segundo turno, no hace una tercera petición y termina con 1 y `step limit reached (2)`.
- Sin `AGENT_MAX_STEPS` se detiene tras 10 peticiones.
- Con `AGENT_MAX_STEPS=1` acepta una respuesta directa y se detiene ante una llamada a herramienta.
- Rechaza `0`, `three` y `-1` con código 2, `AGENT_MAX_STEPS` en stderr y sin peticiones.
- Un HTTP 429 a mitad del ciclo termina con 1, informa `HTTP 429` y conserva los archivos ya escritos.
