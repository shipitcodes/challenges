## Lisp Lexical Tokenizer

Lisp interpreters consume S-expressions framed by parentheses. In this first stage, you will build a lexical scanner dividing source text into tokens: parentheses, strings, numbers, and symbols while skipping whitespaces and line comments.

### Mental Model: Token Classes and Comments

- **Parentheses (`(` and `)`)**: Standalone single-character tokens.
- **Quoted Strings (`"a b"`)**: Spanned by double quotes; spaces inside are preserved as a single string token.
- **Line Comments (`;...`)**: Start with a semicolon and run until `\n`. Stripped during tokenization.
- **Symbols and Numbers**: Contiguous non-whitespace characters bounded by spaces, parens, or semicolons.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "tokenize"` and `source`. Output the token sequence in `tokens`.

#### Input Format

```json
{
  "op": "tokenize",
  "source": "(list 12 \"a b\") ; fin"
}
```

#### Output Format

```json
{
  "tokens": [
    "(",
    "list",
    "12",
    ""a b"",
    ")"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Scan loop**:
   - Skip whitespaces.
   - Skip `;` comments until newline.
   - Emit `(` or `)` tokens.
   - Capture quoted strings `"..."`.
   - Accumulate atom symbols/numbers.
2. **Emit output**: Print JSON object with `tokens`.

### Acceptance Criteria

- ✅ Separates parens cleanly.
- ✅ Handles quoted strings with internal whitespace.
- ✅ Discards comments following semicolons.
