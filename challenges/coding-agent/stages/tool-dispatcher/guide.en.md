## Run a turn with several calls

Imagine that the model requests a write and a read of the same file in one turn. Running both actions in parallel could return the old version.

When `tool_calls` carries several calls:

- Run them **in order**, one at a time: the second sees the changes of the first (writing and then reading the same file works).
- Append **one `tool` message per call**, in the same order, each with its own `tool_call_id`.
- Keep the assistant message whole: if it carries text in `content` next to `tool_calls` (for example `I will read the first line.`), that text goes into the history.
- A failing call does not prevent the following ones from running.
- Only after answering every call do you make the next request.

## Validate before execution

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

> [!TIP] If results are missing after an error
>
> Try two calls: read a missing file and write another one. In `model-requests messages 2`, expect one `assistant` message followed by two `tool` messages, first the error and then the confirmation.
