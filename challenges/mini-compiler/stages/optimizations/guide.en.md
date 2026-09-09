## Compiler Optimizations (Constant Folding and Dead Code)

Optimizations improve bytecode density and execution speed via compile-time transformations.

### Mental Model: AST Simplification

- **Constant Folding**: Evaluate deterministic constant operations at compile time ($2 + 3 	o 5$).
- **Dead Code Elimination**: Prune unreachable statements following constant conditions or returns.

### Your Goal in this Stage

Apply constant folding and bytecode optimization passes for `op: "optimizations"`.

#### Input Format

```json
{
  "op": "optimizations",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "optimizations",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "optimizations"` and `fixture`.
2. **Constant folding**: Simplify constant expression trees.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Precalculates constant expressions.
- ✅ Prunes unreachable code paths.
