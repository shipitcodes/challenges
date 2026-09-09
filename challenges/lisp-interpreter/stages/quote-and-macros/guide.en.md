## Metaprogramming: quote (') and Macros (define-macro)

In Lisp, code is data. `quote` (or `'`) treats expressions as verbatim data. `define-macro` defines syntax transformers that receive raw unevaluated AST arguments and return transformed code to be evaluated.

### Mental Model: Macroexpansion and Quoting

- `'expr` / `(quote expr)`: Yields the raw AST without evaluation.
- `define-macro`: Binds a macro transformer; invocation expands the AST first, then evaluates the expanded AST.

### Your Goal in this Stage

Support `quote` and macro definitions via `define-macro`.

#### Input Format

```json
{
  "op": "eval",
  "source": "(begin (define-macro unless (lambda (c x) (list 'if c '() x))) (unless #f 42))"
}
```

#### Output Format

```json
{
  "value": 42
}
```

### Step-by-Step Implementation Guide

1. **Implement `quote`**: Return un-evaluated argument.
2. **Implement `define-macro`**: Tag function binding as macro.
3. **Macroexpansion**: When operator is a macro, invoke with unevaluated ASTs, then evaluate returned AST.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Prevents evaluation under `quote`.
- ✅ Correctly expands and evaluates macro transforms.
