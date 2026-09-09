## Lexical Environments and Scoping

Variables resolve through chained lexical scopes. Scopes search from inner local environments out toward the global frame.

### Mental Model: Environment Frame Hierarchy

The `env` array orders scopes from innermost (index 0) to outermost:

- `[{"x": 2}, {"x": 1}]`
- Searching for `"x"` checks index 0 first, finding `2` and shadowing the outer `1`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "lookup"`, variable `name`, and `env`. Return resolved `value`.

#### Input Format

```json
{
  "op": "lookup",
  "name": "x",
  "env": [{ "x": 2 }, { "x": 1 }]
}
```

#### Output Format

```json
{
  "value": 2
}
```

### Step-by-Step Implementation Guide

1. **Iterate frames**: Loop through frames in `env`.
2. **Check membership**: If key exists in frame, return immediately.
3. **Handle missing variable**: Fail with stderr `error` if not bound.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Resolves innermost binding first (shadowing).
- ✅ Traverses outer scopes.
- ✅ Rejects unbound symbols.
