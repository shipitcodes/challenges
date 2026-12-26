## Set a request limit

A model might keep asking to read the same file. To stop the agent from running indefinitely, count **one request to the model as one step**, even if the model asks for several tools.

Read `AGENT_MAX_STEPS` before starting. If it is unset or empty, use `10`. Otherwise it must contain only digits and represent a positive integer. For invalid input, write `error: AGENT_MAX_STEPS must be a positive integer` to stderr, exit with status `2` and send no requests.

## Decide what happens on the last step

- If you receive a final answer, print it and exit with status `0`.
- If you receive calls, run all of them and keep their changes. Send no further request. Leave stdout empty, write `error: step limit reached (<N>) without a final answer` to stderr and exit with status `1`. Replace `<N>` with the limit.

Try `AGENT_MAX_STEPS=1`. The agent has one chance to answer directly. If it asks for a tool, it can run that tool but cannot query the model again.

> [!TIP] How to test a one-step limit
>
> The first command gets text. The second gets a call and should exit with status `1`.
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

> [!TIP] Optional · Try OpenRouter
>
> Once the tests pass, use a disposable folder without secrets or symbolic links. Real requests can cost credits and the agent can modify files. Set `OPENROUTER_API_KEY` in your environment and choose a [tool-capable model](https://openrouter.ai/models "OpenRouter model catalog") for `OPENROUTER_MODEL`. From that folder, run `python3 /path/to/project/main.py "Create hello.txt"` or `bun /path/to/project/src/index.ts "Create hello.txt"`. Keep the key out of the code.

> [!TIP] Review the full loop
>
> 1. Send `model`, `tools` and the entire history, starting with `system` and `user`.
> 2. If there are calls, append the `assistant` message once and the `tool` results in order. Return to step 1.
> 3. If there are no calls and the model returns text, print only that final answer followed by a newline and exit with status `0`.
>
> Each request stands alone. Omit an earlier message and the model loses that part of the conversation.
>
> If a request fails, exit with status `1` and preserve files already changed.
