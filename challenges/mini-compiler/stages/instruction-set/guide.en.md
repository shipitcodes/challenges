## Instruction set

The frontend is complete: your compiler accepts only valid programs and explains invalid ones well. The **backend** starts now. Before translating the tree you define the target language: the **bytecode** of a stack machine, its byte encoding, the constant pool, and a **disassembler** that makes it readable. The new `bytecode` mode prints that disassembly. In this stage you only compile literals, `print`, and expression statements; the next stages add the rest.

### Mental model: chunks of bytes

The compiled program is a list of **chunks**: first `<main>` (the top-level statements), then one per function, in declaration order (stage 13). Each chunk has:

- its code: an array of **bytes**;
- its **constant pool**: the integers it uses, in first-use order, without duplicates;
- `params` and `locals`: how many variable slots it needs (stages 11 and 13).

An instruction takes **1 byte** of opcode and, if it has an operand, **2 more bytes** (a 16-bit unsigned integer). That lets constant indexes reach 65535 and jumps target any byte of the chunk. Each opcode's numeric value and the order of the two operand bytes are up to you; what is observed is the size.

### The complete set

This is all of Mini's bytecode. Define it completely now; the generators of stages 11 to 13 will use it gradually.

| Instruction                   | Bytes | Stack effect                                       |
| ----------------------------- | ----- | -------------------------------------------------- |
| `CONST k`                     | 3     | pushes constant `k` from the pool                  |
| `TRUE`, `FALSE`               | 1     | pushes a boolean                                   |
| `POP`                         | 1     | discards the top                                   |
| `GET_LOCAL s`                 | 3     | pushes slot `s` of the current frame               |
| `SET_LOCAL s`                 | 3     | pops a value and stores it in slot `s`             |
| `FUNC f`                      | 3     | pushes function number `f` as a value              |
| `ADD` `SUB` `MUL` `DIV` `MOD` | 1     | pops `b`, pops `a`, pushes `a op b`                |
| `NEG`, `NOT`                  | 1     | pops `a`, pushes `-a` or `!a`                      |
| `EQ` `NE` `LT` `LE` `GT` `GE` | 1     | pops `b` and `a`, pushes the comparison's boolean  |
| `JUMP t`                      | 3     | continues at byte `t` of the chunk                 |
| `JUMP_IF_FALSE t`             | 3     | pops the condition; if false, continues at `t`     |
| `CALL n`                      | 3     | calls the function sitting below the `n` arguments |
| `RETURN`                      | 1     | returns without a value                            |
| `RETURN_VALUE`                | 1     | pops the result and returns with it                |
| `PRINT`                       | 1     | pops and prints                                    |
| `HALT`                        | 1     | ends the program (last byte of `<main>`)           |

This is a [stack machine](https://en.wikipedia.org/wiki/Stack_machine "Instructions take their operands from a stack and leave their result there"): instructions name no registers; they take values from and leave values on the operand stack.

### Disassembly format

For each chunk, one header line and one line per instruction. Chunks are separated by an empty line.

```text
chunk NAME params=P locals=L instructions=N bytes=B
OOOO MNEMONIC [OPERAND] [; COMMENT]
```

- `instructions` counts instructions and `bytes` is the code size. They are the measure that stage 16 will reduce.
- `OOOO` is the byte offset, in decimal with four digits (`0000`, `0003`, `1044`).
- The operand is decimal. The target of `JUMP` and `JUMP_IF_FALSE` is also written with four digits.
- Comments: `CONST` shows the constant's value; `GET_LOCAL` and `SET_LOCAL`, the variable's name; `FUNC`, the function's name. Other instructions have no comment.

### What is compiled in this stage

| Statement or expression | Code                             |
| ----------------------- | -------------------------------- |
| integer                 | `CONST k`, with `k` in the pool  |
| `true` · `false`        | `TRUE` · `FALSE` (no pool entry) |
| `print e;`              | code for `e`, `PRINT`            |
| `e;` (with a value)     | code for `e`, `POP`              |
| end of `<main>`         | `HALT`                           |

```text
bytecode
print 7;
print 8;
print 7;
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=13
0000 CONST 0 ; 7
0003 PRINT
0004 CONST 1 ; 8
0007 PRINT
0008 CONST 0 ; 7
0011 PRINT
0012 HALT
```

The second `7` reuses index `0`. An empty program compiles to `chunk <main> params=0 locals=0 instructions=1 bytes=1` followed by `0000 HALT`. With 260 distinct constants, the last one is `CONST 259`: the two-byte operand allows it.

### Errors

`bytecode` runs every earlier phase. If there is any error, no code is generated: the diagnostics are printed and the exit code is 65. For example, with `print 1;` followed by `print nope;`, stdout stays empty.

### How to implement it

1. Define the opcodes as constants or an enum, plus a table with each name and whether it takes an operand.
2. Write `emit(op)` and `emit(op, operand)`: they append bytes to the current chunk and return the offset where the instruction started. You will need it to patch jumps in stage 12.
3. Write `constant(value)`: look the value up in the pool and add it if missing.
4. Write the disassembler **by reading the bytes**, not from a separate list of instructions: that proves the encoding is right. To comment `GET_LOCAL` with the variable name you can keep a note per offset when emitting.
5. Also store, per instruction, the source line that produced it: the VM will use it in its error messages (stage 14).

### Test locally

```sh
printf 'bytecode\nprint 42;\n' | ./.shipcode/app
```

It must print the header `chunk <main> params=0 locals=0 instructions=3 bytes=5` and the lines `0000 CONST 0 ; 42`, `0003 PRINT`, and `0004 HALT`.

### When something fails

- **Offsets advance one by one**: instructions with an operand take 3 bytes.
- **Constant indexes repeat or skip**: the pool fills in first-use order and never repeats a value.
- **Index 259 prints as 3**: you stored the operand in a single byte.
- **The empty line between chunks is missing, or there is one at the end**: it goes only **between** chunks; the output ends with the last instruction's newline.

### Acceptance criteria

- ✅ Compiles `print` with a constant and ends `<main>` with `HALT`.
- ✅ An empty program compiles to `HALT`.
- ✅ Reuses the pool index for a repeated constant.
- ✅ Booleans use `TRUE` and `FALSE` instead of the pool.
- ✅ Expression statements discard their value with `POP`.
- ✅ Stores zero and the largest `int` in the pool.
- ✅ Indexes above 255 use the two-byte operand.
- ✅ Programs with errors produce no bytecode.
