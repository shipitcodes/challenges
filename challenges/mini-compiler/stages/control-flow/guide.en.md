## Control Flow AST (if/else and while)

Control flow statements branch and loop execution based on evaluated conditions.

### Mental Model: Branching and Iteration AST Nodes

- `IfStmt`: condition expression, required `then` block, and optional `else` block.
- `WhileStmt`: loop condition evaluated before executing loop body statements.

### Your Goal in this Stage

Represent branching and loops in the AST for `op: "control-flow"`.

#### Input Format

```json
{
  "op": "control-flow",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "control-flow",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "control-flow"` and `fixture`.
2. **Parse control flow**: Construct `IfStmt` and `WhileStmt` nodes.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Parses conditional branches and loops.
