## Stack-Based Virtual Machine Loop

The Virtual Machine executes compiled bytecode in a classic fetch-decode-execute loop with an instruction pointer (`IP`) and operand stack.

### Mental Model: Execution Cycle

1. Read `code[ip++]`.
2. Dispatch opcode:
   - `OP_CONST`: push constant.
   - Arithmetic: pop operands, execute operation, push result.
   - Jumps: modify `ip`.
3. Loop until halt.

### Your Goal in this Stage

Implement the virtual machine interpreter loop for `op: "stack-vm"`.

#### Input Format

```json
{
  "op": "stack-vm",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "stack-vm",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "stack-vm"` and `fixture`.
2. **VM loop**: Execute bytecode instructions against operand stack.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Executes bytecode operations correctly on operand stack.
