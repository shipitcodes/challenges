## A dispatcher that does not break

Your agent already has all three tools and handles one call per turn. With real models that is not enough: a model may request **several tools in the same turn**, invent a tool that does not exist, or send malformed arguments. In this stage you turn tool execution into a **dispatcher**: it receives each call, validates it, runs it, and always produces an answer for the model. No invalid call stops the agent.

## The dispatcher contract

When `tool_calls` carries several calls:

- Run them **in order**, one at a time: the second sees the changes of the first (writing and then reading the same file works).
- Append **one `tool` message per call**, in the same order, each with its own `tool_call_id`.
- Keep the assistant message whole: if it carries text in `content` next to `tool_calls` (for example `I will read the first line.`), that text goes into the history.
- A failing call does not prevent the following ones from running.
- Only after answering every call do you make the next request.

For each call, validate in this order and answer with the **first** problem you find:

1. `function.name` is not `read_file`, `write_file`, or `patch_file` → `error: unknown tool: <name>` (with the received name, or empty when missing).
2. `function.arguments` is not a string holding a JSON **object** (truncated JSON, `""`, an array, a number, `null`) → `error: invalid arguments: expected a JSON object`.
3. Check the parameters in schema order and report the first one that fails:

| Tool         | Parameters, in order                                                     |
| ------------ | ------------------------------------------------------------------------ |
| `read_file`  | `path` (string, required), `start_line`, `end_line` (integers, optional) |
| `write_file` | `path`, `content` (strings, required)                                    |
| `patch_file` | `path`, `old_str`, `new_str` (strings, required)                         |

- A string parameter that is missing or not a string → `error: invalid arguments: <param> must be a string`.
- An optional integer parameter that is missing or `null` is treated as omitted. When present, it must be a JSON number with no fractional part (`2` and `2.0` both mean 2); booleans and strings such as `"2"` are not integers → `error: invalid arguments: <param> must be an integer`.
- Parameters that are not in the schema are ignored.

If everything is valid, run the tool with its rules from the previous stages.

## Complete example

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_a","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"todo.txt\",\"content\":\"buy milk\\n\"}"}},{"id":"call_b","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"todo.txt\",\"old_str\":\"milk\",\"new_str\":\"oat milk\"}"}},{"id":"call_c","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"todo.txt\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"todo.txt is ready."},"finish_reason":"stop"}]}
JSON
agent "Create todo.txt"
cat todo.txt
model-requests messages 2
```

The last lines of the output show three answers, one per id and in order:

```text
  {"role":"tool","tool_call_id":"call_a","content":"File written: todo.txt"}
  {"role":"tool","tool_call_id":"call_b","content":"File patched: todo.txt"}
  {"role":"tool","tool_call_id":"call_c","content":"1: buy oat milk\n"}
```

And with wrongly typed arguments, each call gets its own diagnosis:

| `read_file` `arguments`                                    | Result                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------- |
| `{"path": "notes.txt", "start_line": "2"}`                 | `error: invalid arguments: start_line must be an integer` |
| `{"path": 7}`                                              | `error: invalid arguments: path must be a string`         |
| `{"path": "notes.txt", "end_line": true}`                  | `error: invalid arguments: end_line must be an integer`   |
| `{"path": "notes.txt", "start_line": 1.5}`                 | `error: invalid arguments: start_line must be an integer` |
| `{"path": "notes.txt", "start_line": null, "end_line": 2}` | `1: first line\n2: second line\n`                         |

## Implementation hints

- A tool table (name → function and parameter list) avoids a repeated chain of `if`s and gives you the validation order for free.
- Wrap the decoding of `arguments` in a `try`: `json.loads("")` and `JSON.parse("")` throw.
- Python: `bool` is a subclass of `int`, so `isinstance(True, int)` is `True`. Discard booleans before accepting a number and use `float(value).is_integer()` for the fractional part; convert to `int` before numbering lines.
- TypeScript: `typeof value === "number" && Number.isInteger(value)` already rejects booleans, strings, and `1.5`.
- Keep the dispatcher as a function that takes one call and **always** returns a string; that way the loop needs no special cases.

## How to test locally

Save the example as `/tmp/dispatch.sh` and run `sh harness/run.sh < /tmp/dispatch.sh`. Rename a tool to `run_shell` or change `arguments` to `"[]"` and check that the agent carries on and exits with status 0. Then run `shipcode test`.

## When a test fails

- Only the first call's answer appears: iterate over the whole `tool_calls` array.
- The ids appear swapped: answer in the order the calls arrived.
- `"content":null` instead of the assistant's text: copy `content` exactly as it arrived.
- A `JSONDecodeError` or `SyntaxError` stack trace: the decoding of `arguments` is not protected.
- `end_line: true` reads one line: you are accepting booleans as integers.
- `start_line: null` produces an error: `null` in an optional parameter means omitted.
- `out.txt not created` does not appear: you wrote a file even though `content` was missing.

## Acceptance criteria

- Runs several calls from one turn in order, with one `tool` message per id.
- Keeps the text that accompanies `tool_calls` in the history.
- Answers `error: unknown tool: <name>` for an unknown tool and continues.
- Answers `error: invalid arguments: expected a JSON object` for truncated JSON, an array, or an empty string.
- Reports the first missing required argument.
- Reports wrongly typed arguments: string for integer, number for string, boolean, or decimal.
- Treats `null` in an optional argument as omitted.
- One failure does not prevent the other calls in the turn from running.
