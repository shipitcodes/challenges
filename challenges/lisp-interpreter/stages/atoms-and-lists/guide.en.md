## S-Expression Reader: Atoms and Nested Lists

The Reader converts flat token sequences into an Abstract Syntax Tree (AST) composed of atomic values (numbers, symbols) and nested arrays representing lists.

### Mental Model: AST Types

- **Numbers**: Parsed into native numeric types (`12`, `-3`).
- **Symbols**: Identifiers kept as strings (`"+"`, `"list"`).
- **Lists**: S-expressions enclosed by `(` and `)` map to native arrays.
- **Example**: `"(+ 1 (* 2 3))"` -> `["+", 1, ["*", 2, 3]]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "read"` and `source`. Output the parsed structure under `"ast"`.

#### Input Format

```json
{
  "op": "read",
  "source": "(+ 1 (* 2 3))"
}
```

#### Output Format

```json
{
  "ast": ["+", 1, ["*", 2, 3]]
}
```

### Step-by-Step Implementation Guide

1. **Tokenize source**: Produce token queue.
2. **Recursive descent parser**:
   - `"("`: Read child elements recursively until `")"`.
   - Number string: Convert to numeric float/int.
   - Other: Return symbol string.
3. **Emit output**: Print JSON object with `ast`.

### Acceptance Criteria

- ✅ Converts numeric tokens to native numbers.
- ✅ Creates nested lists from parentheses.
- ✅ Leaves symbol tokens as strings.
