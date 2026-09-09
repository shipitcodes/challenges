## Jump Instructions and Backpatching

Conditional and loop constructs compile into jump opcodes (`OP_JUMP_IF_FALSE`, `OP_JUMP`). Because forward targets are unknown until bodies are compiled, the compiler uses **backpatching**.

### Mental Model: Placeholder Patching

1. Emit jump with dummy offset placeholder; record bytecode index.
2. Compile nested statement body.
3. Calculate real jump delta and rewrite dummy offset in-place.

### Your Goal in this Stage

Implement jump compilation and backpatching for `op: "jumps"`.

#### Input Format

```json
{
  "op": "jumps",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "jumps",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "jumps"` and `fixture`.
2. **Emit placeholder jumps**: Track target patch offsets.
3. **Backpatch**: Write accurate jump deltas.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Accurately computes forward and backward jump offsets.
