## Reader Errors: Unbalanced Parentheses

When syntax violates delimiter balance, the reader must emit structured diagnostics rather than crashing.

### Mental Model: Syntax Error Categories

- **`"unexpected-eof"`**: Open list never closed before end of tokens (e.g. `"(+ 1 2"`).
- **`"unexpected-close"`**: Stray closing parenthesis encountered without matching opener.

### Your Goal in this Stage

Intercept unbalanced parentheses and output a JSON error descriptor under `"error"`.

#### Input Format

```json
{
  "op": "read",
  "source": "(+ 1 2"
}
```

#### Output Format

```json
{
  "error": "unexpected-eof"
}
```

### Step-by-Step Implementation Guide

1. **Check boundary conditions**:
   - If token stream exhausts while reading a list: return `{"error": "unexpected-eof"}`.
   - If reading encounters unexpected `")"`: return `{"error": "unexpected-close"}`.
2. **Emit output**: Print JSON to stdout.

### Acceptance Criteria

- ✅ Identifies truncated expressions as `"unexpected-eof"`.
- ✅ Identifies extra closing parens as `"unexpected-close"`.
