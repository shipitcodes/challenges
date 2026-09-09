## Function Codegen (Chunks, Slots, and Call/Return)

Functions compile into isolated **Chunks** holding their own bytecode sequence, constants, and stack slot layout for parameters and locals.

### Mental Model: Stack Slot Mapping

- Locals map to contiguous stack indices (`slot 0`, `slot 1`).
- Accessed via `OP_GET_LOCAL` and `OP_SET_LOCAL`.
- Calls emit `OP_CALL <arity>`; exits emit `OP_RETURN`.

### Your Goal in this Stage

Compile functions into executable bytecode chunks for `op: "function-codegen"`.

#### Input Format

```json
{
  "op": "function-codegen",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "function-codegen",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "function-codegen"` and `fixture`.
2. **Map local slots**: Assign parameter and local indices.
3. **Compile chunk**: Emit bytecode terminating in `OP_RETURN`.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Maps locals and parameters to stack slots.
- ✅ Compiles function chunks with proper call/return boundaries.
