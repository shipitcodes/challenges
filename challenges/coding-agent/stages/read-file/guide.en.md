## Select only the requested lines

When the model needs two lines from a long file, you can spare it the rest. Add optional integers `start_line` and `end_line` to `read_file`. Both endpoints are inclusive and numbering starts at 1.

For a file containing `one\ntwo\nthree\n`, requesting lines 2 through 3 returns `2: two\n3: three\n`.

## Validate the range in order

Keep the path, file and empty-file checks. If the file has lines:

1. Default `start_line` to 1. If it is below 1, return `error: invalid line range`.
2. If the start exceeds the line count, return `error: start_line <start> is past the last line (<total>)`.
3. Default `end_line` to the last line. If the end precedes the start, return `error: invalid line range`.
4. If the end exceeds the line count, clamp it to the last line.

Send the result with the call ID just as you did for whole files.

> [!TIP] If the last line is missing
>
> Set both `start_line` and `end_line` to 2. Expect a single line prefixed with `2: `. Check whether your slicing operation excludes the end index.

> [!TIP] Review the tool round and whole-file reads
>
> For nonempty `choices[0].message.tool_calls`, keep the entire `assistant` message. Read `function.name` and decode `function.arguments` as a JSON object. Append the result to `messages` with `role` set to `tool`, `tool_call_id` set to the call’s `id` and `content` set to the result or error. Send `model`, `tools` and the full history again. Print only the final answer.
>
> You’ll now receive valid calls to `read_file`. Extract `path` from the arguments and read the whole file. The workspace is the directory where the agent runs.
>
> Before reading, check in order:
>
> 1. If the path starts with `/` or any slash-separated segment is exactly `..`, return `error: path must stay inside the workspace: <path>`. This also rejects `src/../a.txt`.
> 2. If the path does not point to a regular file, return `error: file not found: <path>`.
>
> Use the original path in errors. This textual check does not protect against symbolic links. Work in a disposable directory without secrets.
>
> **Number the result**
>
> Read UTF-8 text without translating line endings. Split on `\n` and keep any `\r`. A trailing newline adds no extra line. Return `(empty file)` for an empty file.
>
> Each line starts with its number from 1, a colon and a space, and ends in `\n`. For a file containing `one\ntwo`, return `1: one\n2: two\n`.
>
> Send that text as the `tool` message’s `content`. Only the model’s final answer should reach the user.
