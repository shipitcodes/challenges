## Tail Call Optimization (TCO)

In Lisp, iteration is expressed via recursion. To support deep recursion without call stack exhaustion, the interpreter must implement **Tail Call Optimization**.

### Mental Model: Tail-Position Frame Reuse

When a function call is the final action before returning, instead of pushing a host stack frame, update arguments in-place and jump back to the body loop.

### Your Goal in this Stage

Evaluate deep tail recursions without exceeding native stack limits.

#### Input Format

```json
{
  "op": "eval",
  "source": "(begin (define loop (lambda (n acc) (if (= n 0) acc (loop (- n 1) (+ acc 1))))) (loop 10000 0))"
}
```

#### Output Format

```json
{
  "value": 10000
}
```

### Step-by-Step Implementation Guide

1. **Iterative trampoline**: Wrap evaluation in a loop; update current `ast` and `env` on tail calls.
2. **Propagate tail position**: Pass tail context through `if` branches and terminal expressions of `begin`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Executes 10,000+ deep recursive steps without stack overflow.
