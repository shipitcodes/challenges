## Your first request to the model

You already know the Chat Completions protocol. In this stage you turn the starter into a real CLI: `agent "<task>"` reads its configuration from the environment, sends the task to the model with an HTTP `POST`, and prints the answer. There are no tools yet: the model replies with text and your agent shows it.

## Getting started

1. Open your language starter's README. Your code goes in `main.py` (Python) or `src/index.ts` (TypeScript); `harness/` is the test harness and **you must not modify it**.
2. `shipcode.yml` runs `sh harness/run.sh`. Each test passes it, on stdin, a `sh` scenario that prepares the fake model and calls your program as `agent`.
3. The starter is intentionally unfinished: it prints `error: implementa el agente...` and exits with status 1, so every test fails at first.
4. Use only the standard library: the [built-in HTTP client](ref:http-client "Python: urllib.request · TypeScript: fetch"), [JSON](ref:json "Python: the json module · TypeScript: JSON.parse and JSON.stringify"), and [environment variables](ref:env "Python: os.environ · TypeScript: process.env"). Do not install SDKs.

## This stage's contract

### Arguments

Your program receives **exactly one argument**: the task. If there are no arguments, more than one, or the task is the empty string, write a line such as `error: usage: agent "<task>"` to stderr (it must contain `usage`), make no request, and exit with status **2**.

### Configuration

| Variable              | When unset or empty            | Use                                               |
| --------------------- | ------------------------------ | ------------------------------------------------- |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Strip trailing `/` and append `/chat/completions` |
| `OPENROUTER_API_KEY`  | send no `Authorization`        | Send `Authorization: Bearer <key>`                |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           | Value of the `model` field                        |

The tests set `OPENROUTER_BASE_URL` to the fake model; the defaults are the real provider's, so you can use your agent outside the tests.

### The request

- Method and URL: `POST {base}/chat/completions`.
- Header `Content-Type: application/json`, with exactly that value.
- JSON body with `model` and `messages`. You will add `tools` in the next stage.
- `messages` always starts with these two messages, in this order:
  1. `{"role": "system", "content": SYSTEM}`
  2. `{"role": "user", "content": <the task as given>}`

`SYSTEM` is this exact text, with no trailing newline (the tests compare it byte for byte; copy it):

```text
You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
```

Key order and whitespace in your JSON do not matter: the fake model decodes the body before showing it.

### The response

With a 2xx status, decode the body and take `choices[0].message`. If its `content` is a string, it is the **final answer**: write it to stdout followed by a newline and exit with status **0**. Ignore the other fields (`id`, `usage`, `finish_reason`...).

### Errors

None of them writes to stdout. All of them write a line starting with `error:` to stderr and exit with status **1**:

| Situation                                                                                 | stderr must contain              |
| ----------------------------------------------------------------------------------------- | -------------------------------- |
| HTTP status outside 200–299 (even when the body is not JSON)                              | `HTTP <status>`, e.g. `HTTP 401` |
| Could not connect, or the connection closed without a response                            | `cannot reach the model API`     |
| 2xx body that is not JSON, lacks `choices`, has empty `choices`, no `message`, or no text | `invalid response`               |

Recommended format: `error: model API returned HTTP 401: No auth credentials found` (append the body's `error.message` when present), `error: cannot reach the model API: <detail>`, and `error: invalid response from the model API`. Never let an exception escape: a stack trace does not meet the contract.

## Complete example

A test scenario (stdin of `harness/run.sh`):

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"I can see the current directory."},"finish_reason":"stop"}]}
JSON
OPENROUTER_MODEL=test/model agent "List the files you can see"
model-requests
model-requests messages
```

Expected output:

```text
I can see the current directory.
request 1: POST /api/v1/chat/completions
  authorization: (none)
  content-type: application/json
  model: "test/model"
request 1: 2 messages
  {"role":"system","content":"You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary."}
  {"role":"user","content":"List the files you can see"}
```

Your agent prints the first line; the `model-requests` helper prints the rest.

### Reading `model-requests`

- No arguments: for each request, the method and path, the `authorization` and `content-type` headers (`(none)` when missing), and the `model` field as a JSON literal.
- `messages [N]`: the messages of each request (or only request N), one per line. For readability it shows only `role`, `tool_call_id`, `content`, and `tool_calls`, in that order, and prints `content` as `null` when it is missing. If request N never arrived, it prints `request N: not received`.
- `tools [NAME]`: the names of the declared tools and, with `NAME`, that tool's full JSON with sorted keys.
- If your agent made no request: `no requests`.

## Implementation hints

- Validate the arguments **before** reading configuration or calling the model.
- Build the body as a dictionary or object and serialize it with your JSON library; send it as UTF-8 bytes.
- Python: `urllib.request.Request(url, data=..., headers=..., method="POST")` and `urllib.request.urlopen(...)`. A non-2xx status raises `urllib.error.HTTPError`, which has `.code` and `.read()`. A refused connection raises `urllib.error.URLError`; one closed without a response raises `http.client.RemoteDisconnected`. Both are `OSError`; protocol errors are `http.client.HTTPException`. Catch `HTTPError` first.
- TypeScript: `fetch(url, { method: "POST", headers, body })` does **not** throw on 4xx/5xx: check `response.ok` and `response.status`. It does throw a `TypeError` when the network fails (details in `error.cause`). Read the body with `await response.text()` and decode it inside `try`. Exit with `process.exitCode = 1` so output is not cut.
- Set `Content-Type` yourself: otherwise `urllib` sends `application/x-www-form-urlencoded` and `fetch` sends `text/plain;charset=UTF-8`.

## Edge cases

- The task and the answer may contain accents and emoji: encode and decode as UTF-8.
- `OPENROUTER_BASE_URL` may end with `/` or have another path (`http://host/compat/v1`): do not hard-code `/api/v1`.
- An HTTP 502 may carry HTML instead of JSON: the error message from the body is optional.
- If `OPENROUTER_API_KEY` is empty, do not send `Authorization: Bearer ` with an empty key.

## How to test locally

From your project root:

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Hello!"},"finish_reason":"stop"}]}
JSON
OPENROUTER_API_KEY=sk-test agent "Say hello"
model-requests
model-requests messages
EOF
echo "exit=$?"
```

For an error, queue `model-reply 401` or `model-reply drop` and use `agent "..." || echo "exit=$?"`. Then run `shipcode test` and, once everything passes, `shipcode submit`.

## When a test fails

- `content-type: application/x-www-form-urlencoded` or `text/plain;charset=UTF-8`: the header is missing.
- `request 1: POST /api/v1//chat/completions`: you did not strip the base URL's trailing slash.
- `model: (none)` or `body is not valid JSON`: the body is not a JSON object with `model`.
- `authorization: Bearer ` in a test without a key, or `(none)` in the test with a key: check how you read `OPENROUTER_API_KEY`.
- You see a stack trace, `TypeError: fetch failed`, or `exit=1` preceded by text: catch the exceptions and do not write to stdout before you have the final answer.
- `requires-exactly-one-task` shows a request: you validated the arguments too late.
- stderr shows `fake-model: aviso: la petición 2 no tiene respuesta programada`: your agent made more requests than the scenario expected.

## Acceptance criteria

- Prints the response `content` and a newline on stdout, with status 0.
- Sends `POST {base}/chat/completions` with `Content-Type: application/json`, the model from `OPENROUTER_MODEL`, and the exact `system` and `user` messages.
- Uses `openai/gpt-4o-mini` when `OPENROUTER_MODEL` is unset.
- Sends `Authorization: Bearer <key>` only when there is a key.
- Honors `OPENROUTER_BASE_URL`, with or without a trailing slash.
- On HTTP 401, exits with 1, no stdout, and `HTTP 401` on stderr.
- On HTTP 502 with an HTML body, does the same with `HTTP 502`.
- On a connection closed without a response, exits with 1 and `cannot reach the model API`.
- On a 200 response without `choices`, exits with 1 and `invalid response`.
- With no task, an empty task, or two arguments, exits with 2, `usage` on stderr, and no requests.
- Preserves UTF-8 text in the task it sends and the answer it prints.
