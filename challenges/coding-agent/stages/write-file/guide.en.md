## Write a complete file

When `function.name` is `write_file`, the model wants to save the entire contents of a file. For example:

```json
{ "path": "docs/note.txt", "content": "Hello" }
```

The first call should create the `docs` directory and the file. Repeat the call with `content` set to `""` and the file should be empty.

## What `write_file` does

Arguments: `path` and `content`, both strings. Apply these rules in order:

1. If the path is refused by the same rule as `read_file` (it starts with `/` or has a `..` segment), the result is `error: path must stay inside the workspace: <path>` and nothing is written.
2. Create any missing parent directories (`src/utils/` for `src/utils/math_utils.py`).
3. Write `content` **exactly**: as UTF-8, without converting line endings and without adding a final newline. If the file existed, its previous content disappears completely.
4. The result is `File written: <path>`.

If writing fails for another system reason (for example, the path is an existing directory), return a result that starts with `error: cannot write <path>`. The tests do not check that case, but your agent must not end with an exception.

Return the result in a `tool` message with the call ID.

> [!TIP] If the file has one extra byte
>
> Check that the [write operation](ref:fs "File and path handling") adds no trailing newline. For `Hello`, `wc -c < docs/note.txt` should print `5` inside the scenario.
