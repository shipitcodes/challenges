## Connect to the test server

For a valid task, send a request with your [built-in HTTP client](ref:http-client "Python includes urllib.request and Bun provides fetch"). Tests start a local server that records incoming requests. You do not need a real key.

## Configure the connection

Read these [environment variables](ref:env "Use os.environ in Python or process.env in TypeScript"). Use the default if a variable is missing or empty.

| Variable              | Default                        |
| --------------------- | ------------------------------ |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           |
| `OPENROUTER_API_KEY`  | No key                         |

Remove trailing slashes from the base URL and append `/chat/completions`. Send a `POST` with `Content-Type: application/json`. If a key is present, include `Authorization: Bearer <key>`. Never print a real key.

The body is a JSON object. For now the simulator only checks the `model` field, for example `{"model":"openai/gpt-4o-mini"}`. Wait for the response and exit with status `0` on success. You’ll complete the body in the next stage.

## Inspect the request

Run this entire block from the project root. `model-reply` queues the response and `model-requests` shows what reached the server. The `harness/run.sh` script sets up the local URL and the temporary `agent` command.

```sh
sh harness/run.sh <<'SCENARIO'
model-reply <<'JSON'
{"choices":[{"message":{"role":"assistant","content":"Done."}}]}
JSON
agent "Say done"
model-requests
SCENARIO
```

Look for `POST /api/v1/chat/completions` and `authorization: (none)`. This stage only checks the outgoing request.

> [!TIP] If the server receives nothing
>
> Check that you read the URL from the environment on each run. A hardcoded URL would bypass the simulator.
