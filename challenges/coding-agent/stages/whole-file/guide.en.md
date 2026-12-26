## Read a project file

You’ll now receive valid calls to `read_file`. Extract `path` from the arguments and read the whole file. The workspace is the directory where the agent runs.

Before reading, check in order:

1. If the path starts with `/` or any slash-separated segment is exactly `..`, return `error: path must stay inside the workspace: <path>`. This also rejects `src/../a.txt`.
2. If the path does not point to a regular file, return `error: file not found: <path>`.

Use the original path in errors. This textual check does not protect against symbolic links. Work in a disposable directory without secrets.

## Number the result

Read UTF-8 text without translating line endings. Split on `\n` and keep any `\r`. A trailing newline adds no extra line. Return `(empty file)` for an empty file.

Each line starts with its number from 1, a colon and a space, and ends in `\n`. For a file containing `one\ntwo`, return `1: one\n2: two\n`.

Send that text as the `tool` message’s `content`. Only the model’s final answer should reach the user.

> [!TIP] How to inspect the history
>
> The test creates a temporary file. Look for three numbered lines in the last message of the second request.
>
> ```sh
> sh harness/run.sh <<'SCENARIO'
> printf 'first line\nsecond line\nthird line\n' > notes.txt
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]},"finish_reason":"tool_calls"}]}
> JSON
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":"The file has three lines."},"finish_reason":"stop"}]}
> JSON
> agent "How many lines does notes.txt have?"
> model-requests messages 2
> SCENARIO
> ```
