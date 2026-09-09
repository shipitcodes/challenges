## Expression Bytecode Generation

The code generator walks expression AST nodes in post-order, emitting stack bytecode operations.

### Mental Model: Post-Order Stack Codegen

Compiling `2 * (3 + 4)`:

1. Push 2 (`OP_CONST 2`).
2. Push 3, Push 4, emit `OP_ADD` (evaluates to 7).
3. Emit `OP_MUL` (evaluates $2 	imes 7 = 14$).

### Your Goal in this Stage

Compile expression trees into bytecode for `op: "expression-codegen"`.

#### Input Format

```json
{
  "op": "expression-codegen",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "expression-codegen",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "expression-codegen"` and `fixture`.
2. **Post-order codegen**: Emit operand pushes before operator opcodes.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Generates post-order stack instructions for expressions.
