## Your agent starts acting

Your agent already sends the task with the three declared tools and prints text answers. Now it handles the first **tool call**: when the model asks for `read_file`, your program reads a real file from the workspace, returns the result, and asks again. This is the first round of the agent loop.

## The tool round

A response asks for tools when `choices[0].message.tool_calls` is a **non-empty** array. Then:

1. Append the assistant message to the history with `role`, `content`, and `tool_calls` **exactly as they arrived**. If `content` arrived as `null`, send it as `null`.
2. For each call, decode `function.arguments` (it is a JSON string), run the tool, and append a message `{"role": "tool", "tool_call_id": <the call's id>, "content": <result>}`.
3. Send a new request with the same `model`, the same `tools`, and the extended history.
4. If that response carries text, it is the final answer: print it as before.

In this stage every scenario has a single round with a single `read_file` call; multiple rounds arrive in the last stage. If you already write a loop, even better: this stage's tests will keep passing.

A result that starts with `error:` **is not a failure of your program**: it is information for the model. Your agent sends it, continues, and exits with status 0 if a final answer arrives afterwards.

## What `read_file` does

Arguments: `path` (string), plus optional `start_line` and `end_line` (integers, counted from 1, inclusive). In this stage the calls always carry correctly typed arguments.

### Paths inside the workspace

The workspace is the current directory. A path is **refused** if it starts with `/` or if any of its `/`-separated segments is exactly `..`. The result is then `error: path must stay inside the workspace: <path>`. It is a strict lexical rule: it also refuses `src/../a.txt`. This way the model cannot read secrets outside the project, such as `../.env` or `/etc/passwd`.

### Result

Apply these rules in order; `<path>` is the path exactly as the model sent it:

1. Refused path → `error: path must stay inside the workspace: <path>`.
2. No regular file at that path (missing or a directory) → `error: file not found: <path>`.
3. Read the file as UTF-8 text, without converting line endings. Split the text into lines on `\n`; a final `\n` does not create an extra empty line (`"a\nb\n"` and `"a\nb"` both have 2 lines). A `\r` stays part of the line.
4. File with no lines → `(empty file)`.
5. `start` = `start_line`, or 1 when missing. If `start` < 1 → `error: invalid line range`.
6. If `start` is greater than the number of lines → `error: start_line <start> is past the last line (<total>)`.
7. `end` = `end_line`, or the total when missing. If `end` < `start` → `error: invalid line range`.
8. If `end` exceeds the total, clamp it to the total. The result is lines `start` to `end`, each as `<number>: <text>` followed by `\n`.

| File `letters.txt` = `alpha`…`epsilon` (5 lines) | Result                                           |
| ------------------------------------------------ | ------------------------------------------------ |
| no range                                         | `1: alpha\n2: beta\n…5: epsilon\n`               |
| `start_line: 2, end_line: 4`                     | `2: beta\n3: gamma\n4: delta\n`                  |
| `start_line: 4`                                  | `4: delta\n5: epsilon\n`                         |
| `start_line: 3, end_line: 99`                    | `3: gamma\n4: delta\n5: epsilon\n`               |
| `start_line: 10`                                 | `error: start_line 10 is past the last line (5)` |
| `start_line: 3, end_line: 2`                     | `error: invalid line range`                      |

## Complete example

```sh
printf 'first line\nsecond line\nthird line\n' > notes.txt
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"The file has three lines."},"finish_reason":"stop"}]}
JSON
agent "How many lines does notes.txt have?"
model-requests messages 2
```

Expected output (the `system` message line is shortened here with `…`; the test shows it in full):

```text
The file has three lines.
request 2: 4 messages
  {"role":"system","content":"You are a coding agent. …"}
  {"role":"user","content":"How many lines does notes.txt have?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]}
  {"role":"tool","tool_call_id":"call_read_1","content":"1: first line\n2: second line\n3: third line\n"}
```

## Implementation hints

- Decode `arguments` with your [JSON library](ref:json "Python: json.loads · TypeScript: JSON.parse"): it arrives as text, for example `"{\"path\":\"notes.txt\"}"`.
- Python: check with `os.path.isfile` and open with `open(path, encoding="utf-8", newline="")`; without `newline=""` Python turns `\r\n` into `\n`. Use `text.split("\n")`, not `splitlines()`, which also splits on other characters.
- TypeScript: use [node:fs](ref:fs "Python: os.path and open · TypeScript: existsSync, statSync, and readFileSync") with `statSync(path).isFile()` (after `existsSync`) and `readFileSync(path, "utf8")`.
- Keep the tool apart from the protocol: a function that takes already-decoded arguments and returns the result string is easy to test on its own.
- Printing a trace such as `[tool] read_file notes.txt` on stderr helps when you use a real model; the tests do not check stderr in successful cases.

## How to test locally

Copy the complete example into a file, for example `/tmp/read.sh`, and run from the project root:

```sh
sh harness/run.sh < /tmp/read.sh
```

Change the `read_file` arguments in the first `model-reply` to try ranges and errors. Then run `shipcode test`.

## When a test fails

- `request 2: not received`: your agent did not make the second request (maybe it printed the null `content` and exited).
- The `assistant` message is missing or shows `"content":""`: copy `content` exactly as it arrived, including when it is `null`.
- `"tool_call_id":null` or a different id: use the `id` of the call you are answering.
- An extra line such as `4: \n`: the final `\n` does not create a line.
- `request 2: no tools` in `resends-model-and-tools`: tools are sent with **every** request.
- The `../secret.txt` test shows `TOP SECRET`: check the path rule before opening the file.

## Acceptance criteria

- Runs `read_file` and sends the result in a `tool` message with the correct `tool_call_id`, after the assistant message.
- The second request repeats `model` and `tools`.
- Returns only lines `start_line` to `end_line`.
- Without `end_line`, reads to the end.
- Clamps `end_line` to the last line.
- Reads files in subdirectories.
- Answers `(empty file)` for an empty file.
- Returns `error: file not found: <path>` to the model and ends with the final answer.
- Reports a `start_line` past the last line.
- Reports a range whose `end_line` is below `start_line`.
- Refuses paths with `..`.
- Refuses absolute paths.
