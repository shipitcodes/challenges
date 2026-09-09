## Expression Parsing (Precedence and Associativity)

Expressions demand precedence climbing or Pratt parsing to honor mathematical precedence (`1 + 2 * 3` $	o$ `1 + (2 * 3)`) and left-associativity.

### Mental Model: Expression AST

- Precedence tiers: comparison $<$ additive $<$ multiplicative $<$ unary prefix.
- Left-associative binary chaining: $a - b - c equiv (a - b) - c$.
- Explicit parentheses override default operator binds.

### Your Goal in this Stage

Parse nested expressions into hierarchical AST nodes for `op: "expressions"`.

#### Input Format

```json
{
  "op": "expressions",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "expressions",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "expressions"` and `fixture`.
2. **Precedence climbing**: Parse atoms and bind higher precedence operators tighter.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Respects arithmetic and relational precedence tiers.
- ✅ Enforces left-associativity.
