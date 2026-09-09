## Static Type Checking

The type checker traverses the AST enforcing semantic type constraints before codegen occurs.

### Mental Model: Type Invariants

- Arithmetic requires numeric operands (`int`), yielding `int`.
- Comparisons evaluate to `bool`.
- Assignments must match target variable type.
- Return expressions must match declared function signature.

### Your Goal in this Stage

Enforce static type validation for `op: "type-checking"`.

#### Input Format

```json
{
  "op": "type-checking",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "type-checking",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "type-checking"` and `fixture`.
2. **Typecheck AST**: Traverse expressions, verifying operand compatibility.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Validates type compatibility across expressions and assignments.
