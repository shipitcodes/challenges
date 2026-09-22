## Literal String Search

In this first stage, you will build the core of `grep`: scanning text line by line for an exact literal substring match and collecting all matching lines.

### Mental Model: Line-by-Line Filtering

`grep` processes text by splitting it into lines separated by `\n`.
For each line:

- Checks whether the line contains the exact `pattern` substring.
- If it does, adds the line to the `matches` list.
- If at least one match is found, `exit` is `0`. If no matches are found, `exit` is `1`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "search"`, literal substring `pattern`, and `text`. Return a JSON object with the list of matching lines in `matches` and the process exit code in `exit`.

#### Input Format

```json
{
  "op": "search",
  "pattern": "sol",
  "text": "sol\nluna\ngirasol\n"
}
```

#### Output Format

```json
{
  "matches": ["sol", "girasol"],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Parse and validate input**: Ensure `op === "search"` and required fields exist.
2. **Split into lines**: Split `text` by `\n`. If trailing newline creates an empty trailing slice, ignore it.
3. **Literal search**: For each line, check if it contains `pattern` (`line.includes(pattern)`). Collect matches.
4. **Determine exit status**:
   - If `matches.length > 0`, set `exit = 0`.
   - If `matches.length === 0`, set `exit = 1`.
5. **Emit output**: Print JSON object with `matches` and `exit` to stdout.

### Acceptance Criteria

- ✅ Finds all lines containing the substring.
- ✅ Case-sensitive matching.
- ✅ Returns `exit: 0` when matches exist and `exit: 1` when no matches are found.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
