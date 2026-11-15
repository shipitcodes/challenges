## Waking the agent up

Your inbox already stores events. Now you write the **worker**: `butler work` takes the pending events and handles them, each one in a short **run**. A run uses the same loop as your coding agent: send the conversation to the model, run the tools it asks for, and repeat until the final answer.

The difference is who reads the result. In a chat, the person reads the final answer. Here nobody reads it: the agent works in the background, and the person only sees what the agent decides to **send** with the `send_message` tool. That message does not go out directly: it goes to the **outbox**, and another piece will deliver it in the last stage. Most well-behaved runs send nothing.

Each run works on a **session**: the transcript of messages and tool calls of that conversation with the model. In this stage every run opens a new session; in the _Sessions: Resume or Start Over_ stage some runs will resume an earlier one.

## The `butler work` contract

`butler work` takes no arguments (with arguments: `error: usage: butler work` and status 2). It validates the environment first, in this order: `BUTLER_MAX_STEPS`, the numeric variables later stages add (`BUTLER_MAX_ATTEMPTS`, `BUTLER_RECENT_MESSAGES`, `BUTLER_MAX_SESSION_MESSAGES`), and `BUTLER_NOW`. Then it handles, one at a time and in order of number, the events that were pending when it started, and exits.

### Configuration

| Variable              | If unset or empty              | Use                                                |
| --------------------- | ------------------------------ | -------------------------------------------------- |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Strip trailing `/` and append `/chat/completions`  |
| `OPENROUTER_API_KEY`  | do not send `Authorization`    | Send `Authorization: Bearer <key>`                 |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           | Value of the `model` field                         |
| `BUTLER_MAX_STEPS`    | `10`                           | Maximum number of requests to the model in one run |

`BUTLER_MAX_STEPS` must consist only of digits and be at least 1. Otherwise, write `error: BUTLER_MAX_STEPS must be a positive integer`, make no request, and exit with status **2**.

### A run, step by step

1. Mark the event as `running` and reserve the next session number: `s1`, `s2`... The number stays used even if the run fails later.
2. Build the system prompt **once** for the whole run. It is this exact text, on two lines with no trailing newline, where the time is `BUTLER_NOW` (or the real time):

   ```text
   You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
   Current time: 2026-11-14T09:00:00Z
   ```

3. Build the `user` message from the event: a line `[<id>] <SOURCE> <ID> at <arrival time>`, a newline, and the body as is. For example, `[e1] chat m1 at 2026-11-14T09:00:00Z` followed by `\nWhat do I have today?`.
4. Send `POST {base}/chat/completions` with `Content-Type: application/json` and a body with `model`, `messages` (the `system` message followed by the transcript), and `tools`, which in this stage declares only `send_message`.
5. Take `choices[0].message` and append it to the transcript exactly as it arrived. If it has `tool_calls` (a non-empty list), run each call in order, append a `tool` message with its `tool_call_id` for each one, and go back to step 4. If it has no calls and `content` is a string, it is the **final answer**: the run finished successfully. The final answer is neither printed nor sent to anyone.

### The `send_message` tool

Declare it exactly like this (key order does not matter):

```json
{
  "type": "function",
  "function": {
    "name": "send_message",
    "description": "Send a message to the person. The outbox delivers it later; your final reply is never shown.",
    "parameters": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The message for the person"
        }
      },
      "required": ["text"]
    }
  }
}
```

Each valid call reserves the next message id (`m1`, `m2`... continuing after the ones already in the outbox) and returns `Message <id> queued`. Call errors are the same as in your coding agent and do not stop the run:

| Situation                                         | Tool result                                          |
| ------------------------------------------------- | ---------------------------------------------------- |
| Unknown (or missing) name                         | `error: unknown tool: <name>` (empty if missing)     |
| `arguments` is not a string holding a JSON object | `error: invalid arguments: expected a JSON object`   |
| A string parameter is missing or is not a string  | `error: invalid arguments: <param> must be a string` |

### Committing at the end

While the run is in progress, the `send_message` messages live only in your program's memory. **When the run finishes successfully**, store them in the outbox with status `pending`, mark the event as `done`, and print one line on stdout:

```text
run <session> <events>: <result>
```

The result is `sent m1 m2` (the messages it sent, in order) or `nothing to send`. If the response to request number `BUTLER_MAX_STEPS` still has `tool_calls`, run those calls as usual, but do not make another request: the run **fails**. Commit nothing (no message reaches the outbox), mark the event as `failed`, print `run s1 e1: failed: step limit reached (<N>)`, and continue with the next event. At the end, `butler work` exits with status 1 if any run failed and with 0 otherwise. With no pending events it prints nothing, does not call the model, and exits with 0.

Committing at the end is what, in the _Recovering from a Crash_ stage, will let you retry an interrupted run without sending the same message twice.

If the model answers with an HTTP error, does not answer, or returns something invalid, exit with status 1 and an `error:` message. What happens to the event in that case is decided in _Recovering from a Crash_.

### `butler outbox`

Prints one message per line, in order: `<id> <status> <text>`, where the text is encoded as a JSON string on a single line, with non-ASCII characters left unescaped (what `json.dumps(text, ensure_ascii=False)` and `JSON.stringify(text)` produce for ordinary text). It takes no arguments.

## Example

```sh
printf 'What do I have today?' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
butler work
butler inbox
butler outbox
model-requests messages 2
```

Expected output:

```text
queued e1
run s1 e1: sent m1
e1 done chat m1
m1 pending "Dentist at 17:00."
request 2: 4 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nWhat do I have today?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}
  {"role":"tool","tool_call_id":"call_1","content":"Message m1 queued"}
```

## The fake model

The tests do not use the internet: the harness starts a fake model on `127.0.0.1` and points `OPENROUTER_BASE_URL` at it. In the scenarios you will see two helpers:

- `model-reply [STATUS|drop]` queues, reading from stdin, the body the fake model will return on the next request (status 200 by default, or `drop` to close the connection without answering). A request with no queued response gets an HTTP 500 and leaves a `fake-model:` warning on stderr.
- `model-requests` shows what it received: with no arguments, the method, path, authorization, and model of each request; `messages [N]` the messages of each request (the system message appears as `{"role":"system"}`); `system N` the full system prompt of request N; and `tools NAME` the declaration of one tool, with sorted keys.

## Implementation hints

- If you finished your coding agent, reuse its [HTTP client](ref:http-client "Python: urllib.request · TypeScript: fetch") and its loop: a run is that loop with another prompt, another `user` message, and other tools.
- Split “handling a run” into a function that receives the events and returns what has to be committed (messages, result). The calling code decides what to store.
- Compute message ids from the last stored one plus the ones this run has already reserved.
- The arrival time in the `user` message is the one `ingest` stored, not the worker's time.

## How to test locally

Save the example as `/tmp/work.sh` and run `sh harness/run.sh < /tmp/work.sh`. Replace `model-requests messages 2` with `model-requests system 1` to see your system prompt. Then run `shipcode test`.

## When a test fails

- `uses-the-exact-system-prompt` shows a different time: you use the real clock instead of `BUTLER_NOW`.
- `final-reply-is-not-delivered` shows a message in the outbox: the final answer is not sent.
- `returns-tool-results` shows `Message m1 queued` twice: reserve a new id on every call.
- `processes-every-pending-event` shows a single run: handle every pending event before exiting.
- `stops-at-the-step-limit` shows `m1 pending`: a failed run does not commit its messages.
- `rejects-invalid-step-limit` shows requests: validate `BUTLER_MAX_STEPS` before calling the model.

## Acceptance criteria

- Handles an event, sends a message, and marks the event as done.
- Sends a `POST` to Chat Completions with the event as the `user` message.
- Sends the exact system prompt with the current time.
- Uses `OPENROUTER_MODEL` and sends `OPENROUTER_API_KEY` as a `Bearer` token.
- Declares `send_message` with its JSON Schema.
- The final answer does not reach the person: nothing to send.
- Returns each result with its `tool_call_id` and numbers the messages.
- Handles every pending event in order, one per run.
- Answers unknown tools and invalid arguments with an error.
- On reaching `BUTLER_MAX_STEPS`, marks the event as failed and sends nothing.
- Refuses an invalid `BUTLER_MAX_STEPS` with status 2 and no requests.
- With no pending events, makes no requests and prints nothing.
