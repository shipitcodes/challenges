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

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
