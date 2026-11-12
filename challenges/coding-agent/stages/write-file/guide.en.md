## From reading to writing

Your agent already handles a tool round with `read_file`. Now add `write_file`, the tool the model uses to create new files (a module, a test, a config file) or to replace a whole one. The round is the same: decode the arguments, run the tool, return the result with its `tool_call_id`, and ask again.

Your program chooses which function to run from `function.name`. In this stage it is enough to tell `read_file` from `write_file`; the dispatcher stage handles unknown names.

## What `write_file` does

Arguments: `path` and `content`, both strings. Apply these rules in order:

1. If the path is refused by the same rule as `read_file` (it starts with `/` or has a `..` segment), the result is `error: path must stay inside the workspace: <path>` and nothing is written.
2. Create any missing parent directories (`src/utils/` for `src/utils/math_utils.py`).
3. Write `content` **exactly**: as UTF-8, without converting line endings and without adding a final newline. If the file existed, its previous content disappears completely.
4. The result is `File written: <path>`.

If writing fails for another system reason (for example, the path is an existing directory), return a result that starts with `error: cannot write <path>`. The tests do not check that case, but your agent must not end with an exception.

`write_file` rewrites the whole file. To change a few lines of a large file, `patch_file`, which you implement in the next stage, is better: it costs fewer tokens and does not risk the rest of the file.

## Complete example

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_w","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.py\",\"content\":\"print('hello')\\n\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Created hello.py."},"finish_reason":"stop"}]}
JSON
agent "Create hello.py"
cat hello.py
model-requests messages 2
```

Expected output (with the `system` message shortened):

```text
Created hello.py.
print('hello')
request 2: 4 messages
  {"role":"system","content":"You are a coding agent. …"}
  {"role":"user","content":"Create hello.py"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_w","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.py\",\"content\":\"print('hello')\\n\"}"}}]}
  {"role":"tool","tool_call_id":"call_w","content":"File written: hello.py"}
```

Notice the double backslash in `\\n`: `arguments` is a JSON string that contains more JSON. Decoding it once gives the object `{"path": "hello.py", "content": "print('hello')\n"}`, whose `content` ends with a real newline.

The tests check files with scenario commands: `cat` for content, `find . -type f | sort` for the file list, and `wc -c` to count bytes.

## Implementation hints

- Python: get the parent directory with `os.path.dirname(path)`; it is the empty string for `hello.py`, and `os.makedirs("")` fails, so create it only when it is not empty (`exist_ok=True` avoids errors when it already exists). Write with `open(path, "w", encoding="utf-8", newline="")`.
- TypeScript: `mkdirSync(dirname(path), { recursive: true })` accepts `.` and existing directories; then `writeFileSync(path, content)` writes UTF-8. See [node:fs](ref:fs "Python: os.makedirs and open · TypeScript: mkdirSync and writeFileSync").
- Check the path **before** creating directories: otherwise `../escape/x.txt` would create `../escape/` even if you then refuse the file.

## How to test locally

Save the example as `/tmp/write.sh` and run `sh harness/run.sh < /tmp/write.sh` from the project root. Change `path` to `src/utils/math_utils.py` and add `find . -type f | sort` to see the created directories. Then run `shipcode test`.

## When a test fails

- `bytes=29` instead of `bytes=28`: you added a final newline or converted the text.
- `overwrites-existing-file` keeps old lines: open the file to replace it, not to update it in place.
- A `FileNotFoundError` or `ENOENT` stack trace: you did not create the parent directories.
- `outside file not created` is missing: your agent wrote outside the workspace.
- The answer is `File written:` with no path: use the path exactly as it arrived in the arguments.

## Acceptance criteria

- Creates a new file and answers `File written: <path>`.
- Replaces an existing file's content completely.
- Creates the missing parent directories.
- Writes the exact UTF-8 bytes without adding a final newline.
- Creates an empty file when `content` is `""`.
- Does not write outside the workspace and answers `error: path must stay inside the workspace: <path>`.
