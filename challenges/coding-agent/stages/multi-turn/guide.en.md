## From one round to many

To fix an addition bug, the model might ask to read a file, change a sign and check the result. Each decision depends on what happened earlier. This pattern of deciding, acting and observing is called **ReAct**.

Your agent can already handle one tool round. Let it repeat that round. Use the simulator while developing the loop. You’ll add a request limit in the next stage.

## Keep the conversation

1. Send `model`, `tools` and the entire history, starting with `system` and `user`.
2. If there are calls, append the `assistant` message once and the `tool` results in order. Return to step 1.
3. If there are no calls and the model returns text, print only that final answer followed by a newline and exit with status `0`.

Each request stands alone. Omit an earlier message and the model loses that part of the conversation.

## When the connection fails

Handle request failures just as you did in the response stage. Exit with status `1` and empty stdout. Keep changes already written to disk.

> [!TIP] How to check the history
>
> After two rounds with one call each, `model-requests messages 3` should show six messages: `system`, `user`, `assistant`, `tool`, `assistant` and `tool`.
