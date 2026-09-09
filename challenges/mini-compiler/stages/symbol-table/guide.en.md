## Symbol Table and Lexical Scoping

The symbol table manages a stack of scope frames, resolving identifiers to their declaring context.

### Mental Model: Scope Stack and Shadowing

- Blocks and functions push new scope frames.
- Identifiers look up from inner frames outwards. Inner bindings shadow outer names.
- Frame pops on block exit.

### Your Goal in this Stage

Resolve variable bindings across scopes for `op: "symbol-table"`.

#### Input Format

```json
{
  "op": "symbol-table",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "symbol-table",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "symbol-table"` and `fixture`.
2. **Traverse scopes**: Push on block entry, pop on exit, lookup from top.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves variable names through nested scopes.
- ✅ Flags undeclared variables.
