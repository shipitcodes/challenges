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
  "tokens": ["(", "list", "12", "\"a b\"", ")"]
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

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
