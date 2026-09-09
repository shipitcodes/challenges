## Invert Matches (-v) and Line Numbers (-n)

Two classic grep flags:

- `-v` (invert match): Selects lines that do **not** match the pattern.
- `-n` (line numbers): Prefixes each matched line with its 1-indexed line number (`"1:first line"`, `"2:second line"`).

### Mental Model: Composing Flags

Flags can be combined in any order (e.g. `flags: ["v", "n"]`):

1. Process lines with 1-based index `lineNum = 1, 2, ...`.
2. Check pattern condition.
3. If `"v"` is active, invert the acceptance condition.
4. If `"n"` is active, format accepted line as `"<lineNum>:<content>"`.

### Your Goal in this Stage

Support flags `"v"` and `"n"` individually and in combination.

#### Input Format

```json
{
  "op": "search",
  "pattern": "ok",
  "text": "ok\nfail\nok\n",
  "flags": ["v", "n"]
}
```

#### Output Format

```json
{
  "matches": ["2:fail"],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Inspect active flags**: Check for `"v"`, `"n"`, and `"i"`.
2. **Iterate with 1-based line number**:
   - Evaluate line match.
   - Invert match condition if `"v"` is present.
   - If selected: prefix with `lineNum + ":"` if `"n"` is present.
3. **Format output**: Set `exit: 0` if matches exist, else `1`. Emit JSON.

### Acceptance Criteria

- ✅ `"v"` selects non-matching lines.
- ✅ `"n"` prefixes 1-based line numbers.
- ✅ Seamless combination of `"v"` and `"n"`.
