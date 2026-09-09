## First-Class Anonymous Functions: lambda

The `lambda` special form constructs first-class functions that can be bound, passed, and invoked directly.

### Mental Model: Lambda Instantiation and Invocation

`(lambda (x) (* x x))`:

- Stores parameter list and body AST.
- Invocation binds argument values into a new child environment frame and evaluates the body.

### Your Goal in this Stage

Implement `lambda` definition and immediate function invocation.

#### Input Format

```json
{
  "op": "eval",
  "source": "((lambda (x) (* x x)) 5)"
}
```

#### Output Format

```json
{
  "value": 25
}
```

### Step-by-Step Implementation Guide

1. **Capture lambda**: Return function object holding parameters and body.
2. **Apply function**: Bind arguments to parameter names in a child scope and evaluate body.
3. **Emit output**: Print JSON with `value`.

### Acceptance Criteria

- ✅ Defines and applies anonymous lambda functions.
- ✅ Handles immediate invocation.
