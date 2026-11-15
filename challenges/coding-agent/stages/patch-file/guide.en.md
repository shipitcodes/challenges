## Why agents edit with patches

Your agent already reads and writes files. Rewriting a 500-line file to change one condition wastes tokens and risks everything else: the model may drop a function or change the indentation. That is why coding agents use **exact search and replace**: the model copies the fragment it wants to change (`old_str`) and proposes its replacement (`new_str`). The golden rule: `old_str` must appear **exactly once**. If it does not appear, or appears several times, the patch is refused and the model receives a message explaining how to fix it.

## What `patch_file` does

Arguments: `path`, `old_str`, and `new_str`, all strings. Apply these rules in order:

1. Refused path (starts with `/` or has a `..` segment) → `error: path must stay inside the workspace: <path>`.
2. No regular file at that path → `error: file not found: <path>`.
3. Empty `old_str` → `error: old_str must not be empty`.
4. Read the file as UTF-8, without converting line endings, and count the non-overlapping occurrences of `old_str`, left to right (what `str.count` in Python or `split` in TypeScript do):
   - 0 → `error: old_str not found in <path>`.
   - more than 1 → `error: old_str matches <n> times in <path>; add surrounding lines to make it unique`.
5. Exactly 1 → replace that occurrence with `new_str` **literally**, write the file, and answer `File patched: <path>`.

In every error case the file stays untouched. `new_str` may be empty: that deletes a fragment. The rest of the file, including `\r\n`, is kept byte for byte.

## Complete example

```sh
printf 'def add(a, b):\n    return a - b\n\n\ndef multiply(a, b):\n    return a * b\n' > calc.py
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_p","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"calc.py\",\"old_str\":\"(a, b):\",\"new_str\":\"(x, y):\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"I need more context."},"finish_reason":"stop"}]}
JSON
agent "Rename the parameters"
model-requests messages 2
```

`(a, b):` appears in both functions, so the patch is refused. The last line of the output is:

```text
  {"role":"tool","tool_call_id":"call_p","content":"error: old_str matches 2 times in calc.py; add surrounding lines to make it unique"}
```

With `old_str` set to `return a - b` and `new_str` set to `return a + b`, the result would be `File patched: calc.py` and `cat calc.py` would show the fixed function.

## Literal replacement: watch out for `$`

In TypeScript, `text.replace(old, replacement)` interprets special patterns inside `replacement`: `$&` becomes the matched text and `$$` becomes a single `$` ([String.replace rules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/replace#specifying_a_string_as_the_replacement "Special patterns such as $$ and $& inside the replacement string")). A shell script with `$$` or `$1` would come out corrupted. Use a function as the replacement, or slice and concatenate around the match position. In Python, `str.replace(old, new, 1)` is already literal.

## Implementation hints

- Reuse the path and regular-file checks from `read_file`.
- Python: read and write with `newline=""`. Without it, a file with `\r\n` would be saved with `\n` on every line, even if you only changed one word.
- TypeScript: `text.split(old).length - 1` counts non-overlapping occurrences; `indexOf` gives the position to slice at.
- Count before writing: never write the file when you are going to answer with an error.

## How to test locally

Save the example as `/tmp/patch.sh` and run `sh harness/run.sh < /tmp/patch.sh`. Add `cat calc.py` at the end to see that the file did not change. Try missing, empty, and multi-line `old_str` values (`"old_str":"def multiply(a, b):\n    return a * b\n"` inside `arguments`). To see `\r` characters, use `tr '\015' '#' < file`. Then run `shipcode test`.

## When a test fails

- `inserts-replacement-literally` shows the old text where `$&` belonged, or a single `$` instead of `$$`: your replacement is not literal.
- `preserves-crlf-line-endings` shows lines without `#`: you lost the `\r` characters when reading or writing.
- `reports-ambiguous-match` says `1 times` or applies the change: you counted only the first occurrence.
- The file changed in an error case: write only when there is exactly one match.
- `../settings.py` changed to `xyz`: the path check is missing.

## Acceptance criteria

- Replaces the single match and answers `File patched: <path>`.
- Replaces multi-line blocks.
- Deletes the fragment when `new_str` is empty.
- Inserts `new_str` literally, including `$1`, `$$`, and `$&`.
- Keeps the `\r\n` endings in the rest of the file.
- Reports `error: old_str not found in <path>` and leaves the file untouched.
- Reports how many times an ambiguous `old_str` appears and leaves the file untouched.
- Reports `error: file not found: <path>`.
- Refuses an empty `old_str`.
- Does not modify files outside the workspace.
