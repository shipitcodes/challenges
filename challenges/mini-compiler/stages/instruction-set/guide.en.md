## Bytecode Instruction Set Architecture (ISA)

The compiler targets a stack-based bytecode virtual machine powered by an instruction set and a constant pool.

### Mental Model: Stack Opcodes

- `OP_CONST`: Pushes constant from pool onto stack.
- `OP_ADD`, `OP_SUB`, `OP_MUL`, `OP_DIV`: Pop operands, compute, push result.
- `OP_GET_LOCAL`, `OP_SET_LOCAL`: Access indexed stack slots.
- `OP_JUMP`, `OP_JUMP_IF_FALSE`, `OP_CALL`, `OP_RETURN`.

### Your Goal in this Stage

Define and encode the VM instruction set for `op: "instruction-set"`.

#### Input Format

```json
{
  "op": "instruction-set",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "instruction-set",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "instruction-set"` and `fixture`.
2. **Define opcodes**: Enumerate byte opcodes and constant pool encoding.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Defines complete stack bytecode ISA.
