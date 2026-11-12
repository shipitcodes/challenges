## The stack virtual machine

Your compiler already produces bytecode for complete programs. Now you build the machine that **runs** it. The new `run` mode compiles the program and executes it on your VM; stdout receives exactly what the program prints. In this stage the VM runs `<main>`: arithmetic, variables, jumps, and `print`. Function calls arrive in stage 15.

### Mental model: fetch, decode, execute

The VM keeps an **instruction pointer** (`ip`) and a **value stack**. Each turn of the loop reads the opcode at `ip`, reads its operand if it has one, advances `ip`, and performs the effect described in stage 10. A `JUMP` simply changes `ip`. The loop ends at `HALT`.

```text
loop:
  op = code[ip]
  if op has an operand: arg = code[ip+1..ip+2]
  ip = ip + size(op)
  match op: ...
```

Variables live **on the same stack**: at start-up, reserve `locals` slots for `<main>` at the base of the stack. `GET_LOCAL s` reads `stack[base + s]` and `SET_LOCAL s` writes there. Temporary values of expressions are pushed above them.

A value is an `int`, a `bool`, or a function (stage 15). Type checking guarantees that every instruction receives the right type, so the VM does not need to check it.

### 32-bit integers

| Operation        | Exact rule                                                                      |
| ---------------- | ------------------------------------------------------------------------------- |
| `+ - *` and `-x` | result modulo 2³², read as two's complement: `2147483647 + 1` = `-2147483648`   |
| `/`              | truncates toward zero: `-7 / 2` = `-3`; `-2147483648 / -1` = `-2147483648`      |
| `%`              | sign of the dividend: `7 % -3` = `1`, `-7 % 3` = `-1`; `-2147483648 % -1` = `0` |
| `/` or `%` by 0  | runtime error `division by zero`                                                |

Each language gets there differently; see [your language's integer arithmetic](ref:wrapping "How to wrap at 32 bits without undefined behaviour"):

- **Rust**: `wrapping_add`, `wrapping_sub`, `wrapping_mul`, `wrapping_div`, `wrapping_rem`, and `wrapping_neg` on `i32`. Check for zero **before** dividing: `wrapping_div` by zero still panics.
- **C++**: `int32_t` overflow is undefined behaviour. Compute in `uint32_t`, where wrapping is defined, and convert back: `static_cast<int32_t>(static_cast<uint32_t>(a) + static_cast<uint32_t>(b))`. Handle `b == -1` separately for `/` (result `-a`, wrapped) and `%` (result `0`).
- **TypeScript**: numbers are doubles. `(a + b) | 0` brings a result back to 32 bits; to multiply, use `Math.imul`, because `a * b` can lose precision before the `| 0`. Division is `(a / b) | 0`. A `%` result can be `-0`: apply `| 0` to it.

### `print` and runtime errors

`print` writes the value and a newline: integers in decimal (with `-` when negative) and booleans as `true` or `false`.

If a division fails, the VM stops. What the program already printed **stays** on stdout, stderr receives the error, and the exit code is `70`:

```text
run
print 1;
let zero = 0;
print 10 / zero;
print 2;
```

stdout:

```text
1
```

stderr:

```text
runtime error: division by zero
  at <main> (line 3)
```

The second line is a **trace**: the chunk name and the line of the `/` or `%` operator that failed. In stage 15 the trace gets one line per active call.

### How to implement it

1. Keep the VM separate from the compiler: it receives the list of chunks and never looks at the tree.
2. Represent values with a tagged union (an enum in Rust, `std::variant` or a struct in C++, a tagged object in TypeScript).
3. Implement the loop with a `switch`/`match` on the opcode. Pop the right operand **first**: `b = pop(); a = pop();`.
4. Use the line table you stored while emitting to build the trace.
5. Accumulate output or write through a buffer, and flush it before exiting, also on errors.

### Test locally

```sh
printf 'run\nprint 7 / 2;\nprint -7 %% 3;\nprint 2147483647 + 1;\n' | ./.shipcode/app
```

It must print `3`, `-1`, and `-2147483648`. In `printf`, `%%` writes a single `%`.

### When something fails

- **`SUB` or `DIV` with reversed results**: pop `b` before `a`.
- **`-7 / 2` gives `-4`**: you used floor division; Mini truncates toward zero.
- **TypeScript prints huge numbers**: `| 0` or `Math.imul` is missing.
- **C++ gives different results with `-O2`**: there is a signed overflow; compute in `uint32_t`.
- **The output before the error is missing**: flush stdout before exiting with 70.

### Acceptance criteria

- ✅ Runs arithmetic and prints results.
- ✅ Reads and writes local slots.
- ✅ Division truncates toward zero and `%` takes the sign of the dividend.
- ✅ Integers wrap around as 32-bit two's complement.
- ✅ Dividing the minimum `int` by `-1` wraps instead of failing.
- ✅ Prints booleans as `true` and `false`.
- ✅ Runs loops, `if/else`, and nested loops with block variables.
- ✅ An inner variable does not overwrite the outer one.
- ✅ Division and modulo by zero end with `runtime error: division by zero`, the trace, and exit code 70, keeping earlier output.
