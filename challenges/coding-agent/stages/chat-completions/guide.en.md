## Print the final answer

The server now receives the task. Print only the model’s answer. For example, this body should produce `Done.` followed by a newline.

```json
{ "choices": [{ "message": { "role": "assistant", "content": "Done." } }] }
```

With a 2xx status, decode the body and take `choices[0].message`. If its `content` is a string, it is the **final answer**: write it to stdout followed by a newline and exit with status **0**. Ignore the other fields (`id`, `usage`, `finish_reason`...).

## Distinguish three kinds of failure

In all three cases, leave stdout empty, write a line starting with `error:` to stderr and exit with status **1**.

| Situation                                                                                 | stderr must contain              |
| ----------------------------------------------------------------------------------------- | -------------------------------- |
| HTTP status outside 200–299 (even when the body is not JSON)                              | `HTTP <status>`, e.g. `HTTP 401` |
| Could not connect, or the connection closed without a response                            | `cannot reach the model API`     |
| 2xx body that is not JSON, lacks `choices`, has empty `choices`, no `message`, or no text | `invalid response`               |

## Test an HTTP error

The simulator can return an error status and plain text. This case should show `HTTP 502` on stderr and `exit=1` in the terminal.

```sh
sh harness/run.sh <<'SCENARIO'
model-reply 502 <<'JSON'
<html><body>502 Bad Gateway</body></html>
JSON
agent "Say done" || echo "exit=$?"
SCENARIO
```

> [!TIP] If you get a JSON error
>
> Check the HTTP status before decoding the body. Python’s `urllib` raises `HTTPError` for these responses. Bun’s `fetch` returns a response with the status.

> [!TIP] Review the task and connection
>
> In `main.py` or `src/index.ts` accept exactly one nonempty task. On usage errors, write `usage` to stderr and exit with status `2` without printing or sending requests. Only `sh harness/run.sh` sets up the temporary `agent` command.
>
> Read `OPENROUTER_BASE_URL` (default `https://openrouter.ai/api/v1`), remove trailing slashes and send a `POST` to `/chat/completions` with `Content-Type: application/json`. Include `Authorization: Bearer <key>` only if `OPENROUTER_API_KEY` is set. Use `OPENROUTER_MODEL` or `openai/gpt-4o-mini` for `model`. Treat empty variables as unset.
>
> Send two entries in `messages`, first `system` with the exact text below and then `user` with the task. Both have `role` and `content`.
>
> ```text
> You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
> ```
