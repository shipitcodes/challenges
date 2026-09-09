## Lexical Closures

When a `lambda` is created inside another function, it captures its defining lexical environment (_closure_), retaining access to outer variables even after the parent call has finished.

### Mental Model: Function = Code + Captured Environment

`(define make (lambda (x) (lambda (y) (+ x y))))`
Evaluating `((make 3) 4)` preserves `x = 3` in the closure environment, resolving `(+ x y)` to 7.

### Your Goal in this Stage

Ensure `lambda` captures the defining environment to form proper lexical closures.

#### Input Format

```json
{
  "op": "eval",
  "source": "(begin (define make (lambda (x) (lambda (y) (+ x y)))) ((make 3) 4))"
}
```

#### Output Format

```json
{
  "value": 7
}
```

### Step-by-Step Implementation Guide

1. **Attach scope to closure**: Store current environment on lambda instantiation.
2. **Chain execution**: Evaluate function call with parent pointer set to captured environment.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Correctly preserves outer variable bindings across calls.
