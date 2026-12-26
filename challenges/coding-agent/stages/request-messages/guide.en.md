## Give the model context

Chat Completions receives a conversation in the `messages` field. Add it alongside `model` in your request body. Start with two messages in this order:

1. `system` describes the agent’s job.
2. `user` contains the exact task received from the terminal.

## Build the history

Each message is an object with `role` and `content`. For the task `Hello`, the second message is `{"role":"user","content":"Hello"}`.

For the first message, use these exact instructions as `content` without a trailing newline:

```text
You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
```

Key order and whitespace in your JSON do not matter: the fake model decodes the body before showing it.

## Check the order

Repeat the connection example and replace `model-requests` with `model-requests messages`. Look for `request 1: 2 messages`, the instructions and the task. You can still ignore the response text.

> [!TIP] If quotes or accents get lost
>
> Build objects and use your language’s JSON library to serialize them. Try a task containing `"` or `ñ`.
