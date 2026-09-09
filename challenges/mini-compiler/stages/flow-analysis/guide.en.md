## Control Flow Analysis (Definite Assignment & Returns)

Flow analysis verifies that variables are assigned before use and that non-void functions return a value along every execution path.

### Mental Model: Path Exhaustion

- Both `then` and `else` branches must return, or a subsequent return must exist.
- Variables must receive values on all incoming control flow paths before reads.

### Your Goal in this Stage

Perform control flow diagnostics for `op: "flow-analysis"`.

#### Input Format

```json
{
  "op": "flow-analysis",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "flow-analysis",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "flow-analysis"` and `fixture`.
2. **Analyze flow paths**: Check initialization and return coverage.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Catches uninitialized variable reads.
- ✅ Enforces exhaustive return paths in typed functions.
