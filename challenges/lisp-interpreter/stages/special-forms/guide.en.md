## Special Forms: define, if, begin, and Relational Operators

Special forms bypass normal eager argument evaluation:

- `(define <var> <expr>)`: Binds variable in the current scope.
- `(if <cond> <then> <else>)`: Evaluates condition and only evaluates the chosen branch.
- `(begin <expr1> ...)`: Sequentially evaluates expressions, returning the last value.
- Relational operators: `>`, `<`, `=`.

### Mental Model: Short-Circuiting Control Flow

In `if`, the alternate branch must never execute if the condition is satisfied.

### Your Goal in this Stage

Support special forms `define`, `if`, `begin`, and comparisons.

#### Input Format

```json
{
  "op": "eval",
  "source": "(begin (define x 4) (if (> x 3) x 0))"
}
```

#### Output Format

```json
{
  "value": 4
}
```

### Step-by-Step Implementation Guide

1. **Implement `define`**: Bind evaluated expression to variable in environment.
2. **Implement `if`**: Evaluate condition; dispatch to `then` or `else` lazily.
3. **Implement `begin`**: Evaluate child expressions in sequence; yield terminal value.
4. **Implement comparisons**: Evaluate numeric relations.
5. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Mutates environment with `define`.
- ✅ Lazily evaluates `if` branches.
- ✅ Chains sequential statements with `begin`.
