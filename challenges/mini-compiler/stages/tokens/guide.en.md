## Lexical Analysis (Tokens and Spans)

The lexer scans raw source characters into classified tokens while tracking line and column spans for pinpoint diagnostics.

### Mental Model: Token Classes and Coordinates

- Recognizes keywords (`let`, `if`, `while`, `fn`), identifiers, numbers, operators, and punctuation.
- Attaches `[line, column, length]` coordinate spans to each token.
- Discards whitespaces and comments.

### Your Goal in this Stage

Implement the lexical scanner for `op: "tokens"`.

#### Input Format

```json
{
  "op": "tokens",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "tokens",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "tokens"` and `fixture`.
2. **Scan characters**: Classify tokens with coordinate tracking.
3. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Tokenizes language constructs with accurate line/column spans.
- ✅ Rejects invalid input with non-zero exit code.
