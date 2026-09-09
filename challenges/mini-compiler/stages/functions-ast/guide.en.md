## Function AST (Signatures, Calls, and Returns)

Functions structure modular program logic with typed parameters and return expressions.

### Mental Model: Declarations and Invocations

- `FnDecl`: Name, formal parameters (`x: int`), return type, and body.
- `CallExpr`: Callee identifier and comma-separated arguments.
- `ReturnStmt`: Evaluated return expression.

### Your Goal in this Stage

Parse function declarations, calls, and returns for `op: "functions-ast"`.

#### Input Format

```json
{
  "op": "functions-ast",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "functions-ast",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "functions-ast"` and `fixture`.
2. **Parse function constructs**: `fn` declarations, argument lists, and calls.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Captures typed parameter lists and return types.
- ✅ Parses call expressions and return statements.
