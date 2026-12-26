## Recognize a request for action

When `choices[0].message.tool_calls` is a nonempty array, the model expects a result. Start with one call that **cannot run**. This lets you practice the exchange without touching files.

Read the call’s `id` and `function.name`. The `function.arguments` field holds JSON encoded as a string. Check in this order:

1. If the name matches none of the three declared tools, return `error: unknown tool: <name>`.
2. If the arguments cannot be decoded into a JSON object, return `error: invalid arguments: expected a JSON object`. An array such as `[]` is not a valid object here.

## Return the result to the model

Append the complete assistant message to `messages`, including `content` and `tool_calls`. Then append a `tool` message with the same identifier. For a call to `list_files` with id `call_7`, the message is:

```json
{
  "role": "tool",
  "tool_call_id": "call_7",
  "content": "error: unknown tool: list_files"
}
```

Send another request with the extended history, the same `model` and the same `tools`. Print only the final answer. When the model replies with text, exit with `0` even if the tool failed.

> [!TIP] Try an unknown tool
>
> Run this scenario. The second request should contain four messages in order: `system`, `user`, `assistant` and `tool`.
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
