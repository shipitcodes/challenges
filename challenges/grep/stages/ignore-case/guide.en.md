## Case-Insensitive Search (-i)

The `-i` flag disables case distinction, allowing `"error"` to match `"Error"`, `"ERROR"`, or `"eRrOr"`.

### Mental Model: Normalized Comparison

For case-insensitive matching:

- Normalize both pattern and line to lowercase before comparison:
  `line.toLowerCase().includes(pattern.toLowerCase())`
- **Important**: The string emitted in `matches` must preserve the **original verbatim casing**.

### Your Goal in this Stage

Support the optional `flags: ["i"]` array in the input payload.

#### Input Format

```json
{
  "op": "search",
  "pattern": "error",
  "text": "OK\nError 42\n",
  "flags": ["i"]
}
```

#### Output Format

```json
{
  "matches": ["Error 42"],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Check for `"i"` flag**: Inspect `flags` array.
2. **Conditional comparison**:
   - With `"i"`: compare lowercased strings.
   - Without `"i"`: exact string comparison.
3. **Preserve verbatim lines**: Store original line in `matches`.
4. **Emit output**: Print JSON to stdout.

### Acceptance Criteria

- ✅ Case-insensitive match when `"i"` flag is supplied.
- ✅ Strict case matching when `"i"` is omitted.
- ✅ Preserves original line casing in output.
