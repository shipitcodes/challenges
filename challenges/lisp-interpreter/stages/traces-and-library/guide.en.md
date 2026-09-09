## Standard Library: map, filter, and list

To empower idiomatic programming, Lisp provides foundational higher-order list manipulation functions in its standard environment.

### Mental Model: Higher-Order List Primitives

- `(list x y ...)`: Constructs a list from argument values.
- `(map fn list)`: Applies function to each element, producing a mapped array.
  - Example: `(map (lambda (x) (* x 2)) '(1 2 3))` -> `[2, 4, 6]`.

### Your Goal in this Stage

Preload the standard primitives `list` and `map` into the base environment.

#### Input Format

```json
{
  "op": "eval",
  "source": "(map (lambda (x) (* x 2)) '(1 2 3))"
}
```

#### Output Format

```json
{
  "value": [2, 4, 6]
}
```

### Step-by-Step Implementation Guide

1. **Seed standard library**: Register native implementations for `list` and `map` in root environment.
2. **Evaluate source**: Execute program with standard primitives available.
3. **Emit output**: Print JSON with `value`.

### Acceptance Criteria

- ✅ Supports built-in higher-order `map`.
- ✅ Emits list structures as JSON arrays.
