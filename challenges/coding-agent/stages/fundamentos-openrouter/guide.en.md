## Before you begin: a coding agent is not magic

Tools like Claude Code, Codex, Aider, or OpenCode read and edit files from the terminal. They look like magic, but their core is an ordinary program that does three things in a loop: it **asks a language model over HTTP**, **runs the tools the model requests** against your files, and **sends the results back** until the model gives a final answer.

In this project you’ll build a coding agent in {{language}}. You can use it from the terminal in any folder. For example:

```sh
agent "The add function in calc.{{extension}} subtracts instead of adding. Fix it."
```

When you finish, your agent will have read `calc.{{extension}}`, applied a surgical patch, and printed a summary such as `Fixed add() in calc.{{extension}}`.

> The examples use `agent` inside the Shipcode test harness. If you already have a command with that name, do not run it in your terminal. To run your own program from the project root, use `bun src/index.ts "<task>"` for TypeScript or `python3 main.py "<task>"` for Python.

> **This is a reading stage.** It has no tests: you do not need to run `shipcode test` or `shipcode submit`. Read it to understand the protocol you are about to program and, when you are done, use **Mark as read and continue**. The next stage, _Your First Chat Completions Request_, is the first one with code.

## 1. A language model is an HTTP service

An **LLM** (_Large Language Model_) is a statistical model that, given a conversation, generates the most likely continuation. For you, as a programmer, it is an **HTTP endpoint**: you send a `POST` request with a JSON body and receive JSON back. The server keeps no state: **every request includes the whole conversation**.

In this project you use the [Chat Completions](https://openrouter.ai/docs/api/reference/overview "OpenAI-compatible request and response format exposed by OpenRouter") API, the most widespread format: OpenRouter, OpenAI, and many compatible local servers speak it.

### The request

It is sent to `POST {base}/chat/completions` with the headers `Content-Type: application/json` and, if you have a key, `Authorization: Bearer <key>`. The body has three fields:

```json
{
  "model": "openai/gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "You are a coding agent..." },
    { "role": "user", "content": "Fix the add function in calc.{{extension}}" }
  ],
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "read_file",
        "description": "Read a text file from the workspace...",
        "parameters": {
          "type": "object",
          "properties": { "path": { "type": "string" } },
          "required": ["path"]
        }
      }
    }
  ]
}
```

- `model`: the model identifier, for example `openai/gpt-4o-mini`.
- `messages`: the conversation in order. Each message has a **role**:
  - `system`: the agent's standing instructions (who it is and how to work).
  - `user`: the task the person typed.
  - `assistant`: what the model answered in earlier turns.
  - `tool`: the result of a tool your program ran.
- `tools`: the functions the model may request, described with [JSON Schema](https://json-schema.org/understanding-json-schema/reference/object "A JSON vocabulary that describes an object's shape: properties, types, and required fields").

### The response

A successful response (HTTP 200) contains, among other fields, a `choices` list. Your agent only needs `choices[0].message`:

```json
{
  "id": "gen-1767225600-a1",
  "object": "chat.completion",
  "model": "openai/gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hello! I am ready to help with your code."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 52, "completion_tokens": 11, "total_tokens": 63 }
}
```

If `message` only carries text in `content`, that is the **final answer**: your agent prints it and exits. If the HTTP status is not 2xx, the body usually carries an error such as `{"error":{"code":401,"message":"No auth credentials found"}}` ([OpenRouter errors](https://openrouter.ai/docs/api/reference/errors-and-debugging "Status codes and the error object shape returned by OpenRouter")).

## 2. Tool calls: how the model "acts"

The model cannot open files. Instead, it **asks your program** to run one of the declared tools. In that case `message` carries `tool_calls` instead of a final text:

```json
{
  "role": "assistant",
  "content": null,
  "tool_calls": [
    {
      "id": "call_1",
      "type": "function",
      "function": {
        "name": "read_file",
        "arguments": "{\"path\":\"calc.{{extension}}\"}"
      }
    }
  ]
}
```

Notice three details behind most bugs:

1. `arguments` is a **string** that contains JSON, not an object: you must decode it.
2. Each call has an `id`. Your answer must quote it in `tool_call_id`.
3. `content` may be `null`, or carry text such as "Let me read the file first" next to the calls.

Your program runs the tool and calls the model again with the extended conversation: first **the assistant message as it arrived**, then **one `tool` message per call**, in the same order:

```json
{
  "model": "openai/gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "You are a coding agent..." },
    { "role": "user", "content": "Fix the add function in calc.{{extension}}" },
    {
      "role": "assistant",
      "content": null,
      "tool_calls": [
        {
          "id": "call_1",
          "type": "function",
          "function": {
            "name": "read_file",
            "arguments": "{\"path\":\"calc.{{extension}}\"}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "call_1",
      "content": "2:     return a - b\n"
    }
  ],
  "tools": []
}
```

(In the example `tools` is empty for brevity; your agent sends the full list **with every request**, as the [tool calling guide](https://openrouter.ai/docs/guides/features/tool-calling "OpenRouter's official guide: declaring tools, receiving tool_calls, and returning results") requires.)

```mermaid
---
title: A task that needs a tool
---
sequenceDiagram
  participant P as Person
  participant A as agent
  participant M as Model
  participant F as Files
  P->>A: agent "Fix calc.{{extension}}"
  A->>M: POST chat/completions with system, user, and tools
  M-->>A: tool_calls read_file calc.{{extension}} with id call_1
  A->>F: read calc.{{extension}}
  F-->>A: content
  A->>M: POST with assistant and tool call_1
  M-->>A: content Fixed add
  A-->>P: prints Fixed add
```

## 3. The agent loop (ReAct)

The **ReAct** pattern (_Reason + Act_) describes this loop: the model **reasons** about the task, **acts** by requesting a tool, **observes** the result, and reasons again. With the tools API, your agent's loop is:

1. Send the conversation and the tools.
2. If the response has `tool_calls`, run them, append the assistant message and the results, and go back to step 1.
3. If it only has text, print it: that is the final answer.
4. If a step limit is reached without a final answer, stop with an error. A real model may keep asking for tools; the limit protects your time and your credits.

Tool errors (missing file, ambiguous patch) **do not stop the agent**: they go back to the model as text starting with `error:` so it can fix its next attempt. Only communication failures (HTTP, network, invalid response) end the program.

## 4. API keys and environment variables

An **API key** is a secret credential that identifies your account to the provider: it authenticates you, bills usage, and enforces limits. Treat it like a password:

- Never write it in code or push it to a repository. Bots scan public repositories for keys.
- Keep it in an environment variable (`export OPENROUTER_API_KEY=...` in your terminal) or in a `.env` file listed in `.gitignore`.
- Read it from your program with your language's [environment variable API](ref:env "Python: os.environ · TypeScript: process.env").

**For this project the key is optional.** The tests never use the internet or credentials. You only need it to try your agent with a real model. To get one: go to [openrouter.ai](https://openrouter.ai), sign in, open **Keys**, click **Create Key**, and copy it (it starts with `sk-or-v1-`; it is not shown in full again).

## 5. OpenRouter: a model router

[OpenRouter](https://openrouter.ai/docs/quickstart "OpenRouter quickstart: base URL, authentication, and a first request") is a **router**: one account, one key, and one (OpenAI-compatible) API for models from many providers. Switching models means changing a string: `openai/gpt-4o-mini` for the identifier of another provider's model you pick from its [model catalog](https://openrouter.ai/models "Current list of models, prices, and capabilities such as tool support"). Its base URL is `https://openrouter.ai/api/v1`.

Because the API is OpenAI-compatible, your agent also works against other compatible servers by changing the base URL. That is exactly what the tests do: they point your agent at a local server.

SDKs that wrap this API exist, but in this project you make the HTTP requests yourself with the [standard library HTTP client](ref:http-client "Python: urllib.request · TypeScript: fetch"). That way you see every byte of the protocol and need no dependencies.

## 6. Your program's contract

This is the destination; each stage builds one part.

| Item                  | Contract                                                                         |
| --------------------- | -------------------------------------------------------------------------------- |
| Usage                 | `agent "<task>"`: exactly one non-empty argument                                 |
| Workspace             | the current directory; tools cannot leave it                                     |
| `OPENROUTER_BASE_URL` | API root; defaults to `https://openrouter.ai/api/v1`                             |
| `OPENROUTER_API_KEY`  | when set, sent as `Authorization: Bearer <key>`                                  |
| `OPENROUTER_MODEL`    | defaults to `openai/gpt-4o-mini`                                                 |
| `AGENT_MAX_STEPS`     | maximum model requests; defaults to `10`                                         |
| stdout                | only the final answer, followed by a newline                                     |
| stderr                | diagnostics; errors start with `error:`                                          |
| Exit status           | `0` final answer · `1` network, HTTP, response, or limit failure · `2` bad usage |

## 7. How it is tested without a real model

A real model's answers change and cost money, so the tests use a **fake model** included in your starter (`harness/`). Each test is a small `sh` script that:

1. queues with `model-reply` the exact HTTP responses the "model" will give;
2. creates sample files and runs `agent "..."` in a temporary workspace, with `OPENROUTER_BASE_URL` pointing at the fake model on `127.0.0.1`;
3. prints what the fake model received with `model-requests` and the state of the files with `cat`.

This checks your real agent: real HTTP requests, real files, and the exact message contract, with no credentials or internet. Your starter's README explains the harness and how to run a scenario by hand.

## The road ahead

1. **Your First Chat Completions Request**: the CLI, configuration, the `POST`, and the final answer.
2. **Declaring tools**: the `tools` array with JSON Schema.
3. **read_file**: the first tool round, with `tool_call_id`.
4. **write_file** and 5. **patch_file**: creating and editing files safely.
5. **Dispatcher**: several calls per turn and invalid arguments.
6. **The agent loop**: several turns and the step limit.

## How to continue

1. Mark this stage with **Mark as read and continue**.
2. Open the _Your First Chat Completions Request_ stage and set up your language's starter. Its README lists the requirements (Python 3 or Bun 1.5+, and a POSIX shell).
3. Run `shipcode test`: at first everything fails with `error: implementa el agente...`. That is expected; from there, each stage turns some tests green.
