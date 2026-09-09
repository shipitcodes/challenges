## Call Frames and Function Invocation Stack

To support nested calls and recursion, the VM organizes execution into a **Call Stack** composed of **Call Frames**.

### Mental Model: CallFrame Isolation

Each `CallFrame` records:

- Target function chunk.
- Instruction pointer `ip`.
- Base stack offset indexing parameters and local variable slots.
  `OP_CALL` pushes a frame; `OP_RETURN` yields the return value and pops back to the caller frame.

### Your Goal in this Stage

Support nested call frames and activation records for `op: "call-frames"`.

#### Input Format

```json
{
  "op": "call-frames",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "call-frames",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "call-frames"` and `fixture`.
2. **Call stack**: Push frames on call; restore caller on return.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Isolates local slots across function frames.
- ✅ Handles recursive invocations and returns.
