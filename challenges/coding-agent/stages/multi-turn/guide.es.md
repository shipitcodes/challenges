## De una ronda a varias

Para corregir una suma, el modelo puede pedir leer el archivo, cambiar un signo y comprobar el resultado. Cada decisión depende de lo que ocurrió antes. Esta alternancia entre decidir, actuar y observar se conoce como **ReAct**.

Hasta ahora tu agente resolvía una ronda de herramientas. Haz que pueda repetirla. Usa el simulador mientras desarrollas el ciclo. En la siguiente etapa añadirás el límite de peticiones.

## Conserva la conversación

1. Envía `model`, `tools` y el historial completo, que empieza con `system` y `user`.
2. Si hay llamadas, añade el mensaje `assistant` una sola vez y los resultados `tool` en orden. Vuelve al paso 1.
3. Si no hay llamadas y llega texto, imprime solo esa respuesta final con un salto de línea y termina con `0`.

Cada petición es independiente. Si omites un mensaje anterior, el modelo pierde esa parte de la conversación.

## Cuando la conexión falla

Si una petición falla, aplica los mismos errores que en la etapa de respuesta. Termina con `1`, sin texto en stdout. Los cambios ya escritos permanecen en el disco.

> [!TIP] Cómo comprobar el historial
>
> Tras dos rondas de una llamada cada una, `model-requests messages 3` debe mostrar seis mensajes: `system`, `user`, `assistant`, `tool`, `assistant` y `tool`.
