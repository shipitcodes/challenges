## Change just the requested fragment

If a file has two identical lines, which one should change? With `patch_file` the agent asks for more context instead of guessing. The model must copy enough text to identify exactly one match, leaving out the line numbers added by `read_file`.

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

## Try an ambiguous match

In `red blue red`, searching for `red` produces two matches. Search for `blue red` and replace it with `green` instead. The file should now contain `red green`.

> [!TIP] If a dollar sign changes
>
> In TypeScript, some replacement methods interpret `$&` as the matched text. Preserve `new_str` literally, even when it contains `$&`.
