## Compiling expressions and variables

You already have the instruction set, the constant pool, and the disassembler. Now you translate complete **expressions** and **variables** into stack instructions. Two central backend ideas appear here: post-order traversal and the allocation of **slots** for variables.

### Expressions: post-order

On a stack machine, an operator finds its operands already pushed. So you compile the left operand first, then the right one, and the operator last: a [post-order traversal](https://en.wikipedia.org/wiki/Tree_traversal#Post-order,_LRN "Children first, then the node"). The result is the expression's [reverse Polish notation](https://en.wikipedia.org/wiki/Reverse_Polish_notation "Operators come after their operands").

| Expression | Final instruction |     | Expression | Final instruction |
| ---------- | ----------------- | --- | ---------- | ----------------- |
| `a + b`    | `ADD`             |     | `a == b`   | `EQ`              |
| `a - b`    | `SUB`             |     | `a != b`   | `NE`              |
| `a * b`    | `MUL`             |     | `a < b`    | `LT`              |
| `a / b`    | `DIV`             |     | `a <= b`   | `LE`              |
| `a % b`    | `MOD`             |     | `a > b`    | `GT`              |
| `-a`       | `NEG`             |     | `a >= b`   | `GE`              |
| `!a`       | `NOT`             |     | name       | `GET_LOCAL s`     |

`&&` and `||` need jumps: they arrive in stage 12. Without the optimiser **nothing is folded**: `-2147483647 - 1` compiles to `CONST`, `NEG`, `CONST`, `SUB`.

```text
bytecode
print 2 * (3 + 4);
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=13
0000 CONST 0 ; 2
0003 CONST 1 ; 3
0006 CONST 2 ; 4
0009 ADD
0010 MUL
0011 PRINT
0012 HALT
```

### Variables: slots

Each variable lives in a numbered **slot** of the chunk's frame. The allocation rule is a stack:

- A new variable's slot is the **number of live variables** in the chunk at that moment (0, 1, 2, ...).
- When a block closes, its variables die and their slots become free for whatever follows.
- `locals=` in the header is the **maximum** number of variables alive at the same time.

And the statements:

| Statement    | Code                                                                            |
| ------------ | ------------------------------------------------------------------------------- |
| `let x = e;` | code for `e`, then `SET_LOCAL s` (the slot is reserved **after** compiling `e`) |
| `let x: T;`  | no code; it only reserves the slot                                              |
| `x = e;`     | code for `e`, `SET_LOCAL s`                                                     |
| use of `x`   | `GET_LOCAL s`                                                                   |

`SET_LOCAL` **pops** the value. Reserving the slot after the initial value matters with shadowing:

```text
bytecode
let x = 1;
{
  let x = x + 1;
  print x;
}
print x;
```

```text
chunk <main> params=0 locals=2 instructions=11 bytes=25
0000 CONST 0 ; 1
0003 SET_LOCAL 0 ; x
0006 GET_LOCAL 0 ; x
0009 CONST 0 ; 1
0012 ADD
0013 SET_LOCAL 1 ; x
0016 GET_LOCAL 1 ; x
0019 PRINT
0020 GET_LOCAL 0 ; x
0023 PRINT
0024 HALT
```

The inner `x` gets slot 1; its initial value reads slot 0. Two sibling blocks reuse the same slots: in `let a = 1; { let b = 2; } { let c = 3; let d = 4; } let e = 5;`, `b`, `c`, and `e` use slot 1, `d` uses slot 2, and `locals=3`.

An expression statement with a value, such as `a + 1;`, ends with `POP`.

### How to implement it

1. Write a recursive `compile_expr(e)`: literals and names emit one instruction; operators compile their children and then emit their opcode.
2. Keep a `live` counter per chunk. In a `let`: compile the value, set `slot = live`, increment `live`, and update the maximum. Store the slot **on the declaration** (the stage 6 annotation) so every use can find it.
3. When compiling a block, save `live` on entry and restore it on exit.
4. Attach the variable name to each `GET_LOCAL` and `SET_LOCAL` for the disassembly comment.

### Test locally

```sh
printf 'bytecode\nlet a = 7;\nprint -a;\n' | ./.shipcode/app
```

It must show `locals=1` and the sequence `CONST`, `SET_LOCAL 0 ; a`, `GET_LOCAL 0 ; a`, `NEG`, `PRINT`, `HALT`.

### When something fails

- **`SUB` with swapped operands**: always compile the left operand first.
- **`locals=` is too large**: free slots when each block closes.
- **The inner `x` reads its own slot**: compile the initial value before reserving the slot.
- **`let x: int;` emits something**: a declaration without a value generates no instructions.

### Acceptance criteria

- ✅ Emits operands before their operator.
- ✅ Maps each binary operator to its opcode.
- ✅ Compiles unary `-` and `!` to `NEG` and `NOT`.
- ✅ Assigns one slot per variable; a `let` without a value emits no code.
- ✅ Sibling blocks reuse slots and `locals` is the maximum.
- ✅ A shadowing variable gets a new slot and its initial value reads the old one.
- ✅ An expression statement with a value ends with `POP`.
- ✅ Without `-O` the compiler emits every operation.
