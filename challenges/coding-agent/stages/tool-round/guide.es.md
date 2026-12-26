## Reconoce una petición de acción

Si `choices[0].message.tool_calls` es un arreglo no vacío, el modelo espera un resultado. Empieza con una sola llamada que **no se puede ejecutar**. Así podrás practicar el intercambio sin tocar archivos.

Lee el `id` de la llamada y su `function.name`. El campo `function.arguments` contiene JSON en forma de cadena. Comprueba en este orden:

1. Si el nombre no coincide con ninguna de las tres herramientas declaradas, responde `error: unknown tool: <name>`.
2. Si los argumentos no se pueden decodificar como objeto JSON, responde `error: invalid arguments: expected a JSON object`. Un arreglo como `[]` tampoco es un objeto válido.

## Devuelve el resultado al modelo

Añade a `messages` el mensaje completo del asistente, incluidos `content` y `tool_calls`. Después añade un mensaje `tool` con el mismo identificador. Para una llamada a `list_files` con id `call_7`, el mensaje será:

```json
{
  "role": "tool",
  "tool_call_id": "call_7",
  "content": "error: unknown tool: list_files"
}
```

Envía otra petición con el historial ampliado, el mismo `model` y las mismas `tools`. Imprime solo la respuesta final. Si el modelo contesta con texto, termina con `0` aunque la herramienta haya fallado.

> [!TIP] Prueba una llamada desconocida
>
> Ejecuta este escenario. La segunda petición debe incluir cuatro mensajes en orden: `system`, `user`, `assistant` y `tool`.
>
> ```sh
> sh harness/run.sh <<'SCENARIO'
> model-reply <<'JSON'
> {"choices":[{"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_7","type":"function","function":{"name":"list_files","arguments":"{}"}}]}}]}
> JSON
> model-reply <<'JSON'
> {"choices":[{"message":{"role":"assistant","content":"I need another approach."}}]}
> JSON
> agent "Inspect the project"
> model-requests messages 2
> SCENARIO
> ```
