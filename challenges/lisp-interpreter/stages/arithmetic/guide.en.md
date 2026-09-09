## Arithmetic Evaluation (+, -, *, /)

In this stage, you build the recursive evaluator (`eval`) supporting prefix arithmetic operations.

### Mental Model: Prefix Evaluation

The operator precedes operands:
`(+ 1 (* 2 3))` ->

1. Evaluate sub-expression `(* 2 3)` -> 6.
2. Evaluate `(+ 1 6)` -> 7.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "eval"` and `source`. Compute the numeric result under `"value"`.

#### Input Format

```json
{
  "op": "eval",
  "source": "(+ 1 (* 2 3))"
}
```

#### Output Format

```json
{
  "value": 7
}
```

### Step-by-Step Implementation Guide

1. **Parse AST**: Tokenize and read S-expression.
2. **Evaluate recursively**:
   - Numbers evaluate to themselves.
   - For lists, evaluate arguments first, then apply arithmetic operator (`+`, `-`, `*`, `/`).
3. **Emit output**: Print JSON with `value`.

### Acceptance Criteria

- ✅ Evaluates deeply nested arithmetic expressions.
- ✅ Supports multi-argument operations.
