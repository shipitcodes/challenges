## POSIX Shell Quoting and Escapes

Preserving spaces within arguments requires handling single quotes, double quotes, and backslash escapes.

### Mental Model: Lexer Quoting States

- **Single Quotes (`'...`)**: Verbatim literals without escapes.
- **Double Quotes (`"..."`)**: Preserves whitespace, allows escapes (`\"`, `\\`).
- **Backslash Escape (`\ `)**: Escapes single following character.

### Your Goal in this Stage

Parse quoted arguments and escapes for `op: "quotes-and-escapes"`.

#### Input Format

```json
{
  "op": "quotes-and-escapes",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "quotes-and-escapes",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "quotes-and-escapes"` and `fixture`.
2. **State machine**: Handle single-quoted, double-quoted, and escaped transitions.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Preserves whitespace inside quotes.
- ✅ Handles backslash escaping.
