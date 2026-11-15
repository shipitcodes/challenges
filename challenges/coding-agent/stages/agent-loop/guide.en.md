## Closing the loop

Your agent already talks to the model, declares tools, and dispatches any number of calls per turn. What is missing is what makes it an autonomous agent: **repeating** the round as many times as the model needs and **stopping safely** if it never finishes. That is the complete ReAct loop: reason, act, observe, and start again.

A real task usually takes several turns: read the file, patch it, read it again to verify, and finally answer with a summary.

```mermaid
---
title: The agent loop
---
flowchart TD
  start(["agent task"]) --> req["Request N to the model with the whole history"]
  req --> calls{"Does the response have tool_calls?"}
  calls -- no --> final["Print content and exit with 0"]
  calls -- yes --> run["Run each call and append the results"]
  run --> limit{"Is N equal to AGENT_MAX_STEPS?"}
  limit -- no --> req
  limit -- yes --> stop["error: step limit reached and exit with 1"]
```

## The loop contract

- A **step** is one request to the model. Your agent makes at most `AGENT_MAX_STEPS` requests per task.
- `AGENT_MAX_STEPS` unset or empty means `10`. Any other value must consist only of digits and be at least 1 (`3`, `25`). Every other value (`0`, `-1`, `three`, `2.5`) is a usage error: write `error: AGENT_MAX_STEPS must be a positive integer` to stderr, make no request, and exit with status **2**. Validate it together with the arguments, before the first request.
- Every request carries the whole history: `system`, `user` and, for each earlier turn, the assistant message followed by its `tool` messages.
- If the response has text and no `tool_calls`, it is the final answer: print it and exit with 0, even on the last allowed step.
- If the response to request number `AGENT_MAX_STEPS` still has `tool_calls`, run them as in any turn (their file changes are kept), do **not** make another request, write `error: step limit reached (<N>) without a final answer` to stderr, and exit with status **1** without writing to stdout.
- An HTTP, network, or invalid-response error at any step exits with 1 as in the first stage. Changes from earlier turns are **not** undone.

## Complete example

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

Expected output (with the `system` message shortened):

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

With `AGENT_MAX_STEPS=2` and a model that requests tools in both turns, the agent runs the second turn's calls, makes no third request (`model-requests messages 3` prints `request 3: not received`), and exits with `error: step limit reached (2) without a final answer`.

## Implementation hints

- If earlier stages handled a single round, turn it into a loop with a request counter. The loop body is what you already have: request, check `tool_calls`, dispatch, and extend the history.
- Read and validate `AGENT_MAX_STEPS` as a string: checking that every character is a digit keeps `int("-1")` or `Number("2.5")` from slipping through.
- Keeping the history as a single growing list makes it easy to always send the whole conversation.
- A per-step trace on stderr (`[step 2] patch_file calc.py`) helps you understand a real model; it does not change the test output.

## How to test locally

Save the example as `/tmp/loop.sh` and run `sh harness/run.sh < /tmp/loop.sh`. For the limit, prefix `agent` with `AGENT_MAX_STEPS=2`, append `|| echo "exit=$?"`, and check stderr. Then run `shipcode test`: it runs the tests of every stage.

## Try it with a real model

With every test green you have a working coding agent. Try it with OpenRouter in a throwaway folder (each request spends your account's credits):

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
mkdir -p /tmp/demo && cd /tmp/demo
printf 'def add(a, b):\n    return a - b\n' > calc.py
python3 /path/to/your/project/main.py "The add function in calc.py subtracts. Fix it."
```

In TypeScript use `node /path/to/your/project/src/index.ts`. Pick a tool-capable model with `OPENROUTER_MODEL` (the [catalog](https://openrouter.ai/models "Filter models by tools support") says which ones). If the model goes in circles, `AGENT_MAX_STEPS` stops it.

Ideas to keep going: a `list_files` tool so the model can discover the project, a tool that runs tests after the person confirms, retries with backoff on HTTP 429, or resolving real paths so a symbolic link cannot take the agent out of the workspace.

## When a test fails

- `request 11: not received` is missing: the default limit is not 10, or you are not counting requests.
- `stops-at-step-limit` shows `request 3`: you made a request after reaching the limit.
- `stops-at-step-limit` does not show `step 2`: you did not run the calls of the last allowed turn.
- `answers-within-limit-of-one` fails on the first line: with a limit of 1, a direct answer is valid.
- `rejects-invalid-step-limit` shows requests or `exit=1`: validate `AGENT_MAX_STEPS` before calling the model and use status 2.
- `keeps-changes-after-http-error` does not show `# Draft`: do not undo changes or delay writing files until the end.

## Acceptance criteria

- Chains several tool rounds with the whole history until the final answer.
- Combines writing, patching, and several calls per turn to complete a task.
- With `AGENT_MAX_STEPS=2`, runs the second turn, makes no third request, and exits with 1 and `step limit reached (2)`.
- Without `AGENT_MAX_STEPS`, stops after 10 requests.
- With `AGENT_MAX_STEPS=1`, accepts a direct answer and stops at a tool call.
- Refuses `0`, `three`, and `-1` with status 2, `AGENT_MAX_STEPS` on stderr, and no requests.
- An HTTP 429 mid-loop exits with 1, reports `HTTP 429`, and keeps the files already written.
