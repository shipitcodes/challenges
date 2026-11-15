## Jumps and patching

You already compile expressions and variables in a straight line. Now the code must **choose** and **repeat**: `if`, `while`, and the short-circuit operators `&&` and `||` become jumps. The classic challenge is that, when you emit a forward jump, you do not know yet where it goes. The solution is [backpatching](https://en.wikipedia.org/wiki/Backpatching "Emitting a jump with a provisional target and fixing it once the target is known"): emit the jump with a provisional target and fix it later.

### Targets are absolute

The operand of `JUMP` and `JUMP_IF_FALSE` is the **byte offset** of the target instruction inside the chunk, and the disassembler prints it with four digits. `JUMP_IF_FALSE` always pops the condition, whether it jumps or not. A target may be the byte right after a branch's last instruction, including the final `HALT`.

### The five templates

Each construct compiles exactly like this (`L` marks the offset a jump points to):

```text
if c { A }                 if c { A } else { B }        while c { A }
  <c>                        <c>                         L0: <c>
  JUMP_IF_FALSE L1           JUMP_IF_FALSE L1                JUMP_IF_FALSE L1
  <A>                        <A>                             <A>
L1:                          JUMP L2                         JUMP L0
                         L1: <B>                         L1:
                         L2:

a && b                     a || b
  <a>                        <a>
  JUMP_IF_FALSE L1           JUMP_IF_FALSE L1
  <b>                        TRUE
  JUMP L2                    JUMP L2
L1: FALSE                L1: <b>
L2:                      L2:
```

`a && b` is "if `a` then `b`, else `false`", and `a || b` is "if `a` then `true`, else `b`". Both are the `if/else` template applied to expressions, and they guarantee that `b` is not evaluated when it is not needed. An `else if` chain is an `if` inside the else branch: each `JUMP` at the end of a finished branch points to the end of **its** `if`, which in a chain coincides with the end of the whole chain.

```mermaid
---
title: if/else in bytecode
---
flowchart TB
  c["condition"] --> jif{"JUMP_IF_FALSE"}
  jif -- true --> a["then branch"]
  jif -- false --> b["else branch"]
  a --> j["JUMP to the end"]
  j --> fin["next instruction"]
  b --> fin
```

### Examples

```text
bytecode
let x = 1;
if x > 0 {
  print 1;
} else {
  print 2;
}
```

```text
chunk <main> params=0 locals=1 instructions=12 bytes=28
0000 CONST 0 ; 1
0003 SET_LOCAL 0 ; x
0006 GET_LOCAL 0 ; x
0009 CONST 1 ; 0
0012 GT
0013 JUMP_IF_FALSE 0023
0016 CONST 0 ; 1
0019 PRINT
0020 JUMP 0027
0023 CONST 2 ; 2
0026 PRINT
0027 HALT
```

```text
bytecode
let i = 0;
while i < 3 {
  i = i + 1;
}
print i;
```

```text
chunk <main> params=0 locals=1 instructions=14 bytes=34
0000 CONST 0 ; 0
0003 SET_LOCAL 0 ; i
0006 GET_LOCAL 0 ; i
0009 CONST 1 ; 3
0012 LT
0013 JUMP_IF_FALSE 0029
0016 GET_LOCAL 0 ; i
0019 CONST 2 ; 1
0022 ADD
0023 SET_LOCAL 0 ; i
0026 JUMP 0006
0029 GET_LOCAL 0 ; i
0032 PRINT
0033 HALT
```

The loop goes back to `0006`, where the condition starts, not to `0000`. Variables declared inside a body follow the slot rules of stage 11: the body is a block.

### How to implement it

1. `emit(JUMP_IF_FALSE, 0)` returns the instruction's offset. Keep it.
2. When you reach the target, `patch(offset)`: write the current code size into the operand's two bytes.
3. For a backward jump (`while`), record the offset where the condition starts **before** compiling it and emit it directly.
4. For `&&` and `||` use the same two functions: no new opcodes are needed.

### Test locally

```sh
printf 'bytecode\nlet a = true;\nprint a || false;\n' | ./.shipcode/app
```

It must show `JUMP_IF_FALSE`, `TRUE`, `JUMP`, and, at the first jump's target, `FALSE` (the operand `b`), followed by `PRINT`.

### When something fails

- **A target points into the middle of an instruction**: you patched before emitting the branch's last instruction.
- **The then branch's `JUMP` lands in the else branch**: the `JUMP` is patched after compiling the else branch, not before.
- **The loop jumps to the start of the chunk**: record the start of the condition, not of the program.
- **A missing `POP` in your VM later**: remember that `JUMP_IF_FALSE` always pops.

### Acceptance criteria

- ✅ `JUMP_IF_FALSE` skips the then branch of an `if` without else.
- ✅ The then branch jumps over the else branch.
- ✅ Patches every jump of an `else if` chain.
- ✅ A loop jumps back to its condition and exits forward.
- ✅ Nested loops patch their own targets.
- ✅ Compiles `&&` as a conditional that pushes `false`.
- ✅ Compiles `||` as a conditional that pushes `true`.
- ✅ Combines short-circuit jumps with loop jumps.
- ✅ A forward jump may target `HALT`.
