## Statements, Assignments, and Blocks

Statements enact state changes: variable declarations (`let x = 10;`), mutations (`x = 20;`), and scoped statement blocks (`{ ... }`).

### Mental Model: Statement AST Hierarchy

- `LetStmt`: Introduces bound identifier and optional initializer.
- `AssignStmt`: Rebinds variable value.
- `BlockStmt`: Chains statements within braces, establishing a local lexical scope.

### Your Goal in this Stage

Parse declarations, assignments, and blocks for `op: "statements"`.

#### Input Format

```json
{
  "op": "statements",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "statements",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "statements"` and `fixture`.
2. **Parse statements**: Branch on `let`, assignments, and braces `{`.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Parses variable bindings and reassignments.
- ✅ Groups nested block statements.
