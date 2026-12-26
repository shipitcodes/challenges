## Pon un límite a las peticiones

Un modelo podría pedir leer el mismo archivo una y otra vez. Para evitar que el agente continúe indefinidamente, cuenta **una petición al modelo como un paso**, incluso si pide varias herramientas.

Lee `AGENT_MAX_STEPS` antes de empezar. Si falta o está vacía, usa `10`. Si tiene valor, solo admite dígitos y debe representar un entero mayor que cero. Ante un valor inválido, escribe `error: AGENT_MAX_STEPS must be a positive integer` en stderr, termina con `2` y no envíes peticiones.

## Decide qué hacer en el último paso

- Si recibes una respuesta final, imprímela y termina con `0`.
- Si recibes llamadas, ejecútalas todas y conserva sus cambios. No hagas otra petición. Deja stdout vacío, escribe `error: step limit reached (<N>) without a final answer` en stderr y termina con `1`. Sustituye `<N>` por el límite.

Prueba con `AGENT_MAX_STEPS=1`. El agente tiene una oportunidad para responder directamente. Si pide una herramienta, podrá ejecutarla pero no volverá a consultar al modelo.

> [!TIP] Cómo probar el límite con una sola petición
>
> El primer comando recibe texto. El segundo recibe una llamada y debe terminar con `1`.
>
> ```sh
> sh harness/run.sh <<'SCENARIO'
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":"Direct answer."},"finish_reason":"stop"}]}
> JSON
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]},"finish_reason":"tool_calls"}]}
> JSON
> AGENT_MAX_STEPS=1 agent "Answer directly"
> AGENT_MAX_STEPS=1 agent "Use a tool" || echo "exit=$?"
> SCENARIO
> ```

> [!TIP] Opcional · Probar con OpenRouter
>
> Cuando pasen las pruebas, usa una carpeta desechable sin secretos ni enlaces simbólicos. Las peticiones reales pueden consumir créditos y el agente puede modificar archivos. Configura `OPENROUTER_API_KEY` en el entorno y elige en `OPENROUTER_MODEL` un [modelo que admita herramientas](https://openrouter.ai/models "Catálogo de modelos de OpenRouter"). Ejecuta desde esa carpeta `python3 /ruta/al/proyecto/main.py "Crea saludo.txt"` o `bun /ruta/al/proyecto/src/index.ts "Crea saludo.txt"`. No guardes la clave en el código.

> [!TIP] Repaso del ciclo completo
>
> 1. Envía `model`, `tools` y el historial completo, que empieza con `system` y `user`.
> 2. Si hay llamadas, añade el mensaje `assistant` una sola vez y los resultados `tool` en orden. Vuelve al paso 1.
> 3. Si no hay llamadas y llega texto, imprime solo esa respuesta final con un salto de línea y termina con `0`.
>
> Cada petición es independiente. Si omites un mensaje anterior, el modelo pierde esa parte de la conversación.
>
> Si falla una petición, termina con `1` y conserva los archivos que ya modificaste.
