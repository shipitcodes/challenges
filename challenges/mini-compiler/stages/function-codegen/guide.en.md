## Compiling functions

Your generator already translates expressions, variables, and control flow of the main program. What makes a language interesting is still missing: **functions**. Each function compiles into its own chunk, with its parameters in the first slots, and calls become `CALL` instructions. Because functions are values in Mini, a direct call and a call through a variable use **the same mechanism**.

### One chunk per function

- The output shows `<main>` first and then one chunk per function, in source order. `fn` declarations generate no code in `<main>`.
- Functions are numbered from 0 in that same order. That number is the operand of `FUNC`.
- In the header, `params=` is the number of parameters. Parameters occupy slots `0` to `params - 1`, and local variables continue with the stage 11 rule. `locals=` counts parameters and locals.

### Functions as values, and calls

| Source                                  | Bytecode                                                 |
| --------------------------------------- | -------------------------------------------------------- |
| function name `f`                       | `FUNC i ; f` (whether it is called or stored)            |
| `callee(a1, ..., an)`                   | code for `callee`, then `a1` ... `an` in order, `CALL n` |
| `return e;`                             | code for `e`, `RETURN_VALUE`                             |
| `return;`                               | `RETURN`                                                 |
| end of a function without a return type | implicit `RETURN`, **always**                            |
| `e;` where `e` has no value             | code for `e` with no `POP`                               |

```text
bytecode
fn add(a: int, b: int) -> int {
  return a + b;
}
print add(1, 2);
```

```text
chunk <main> params=0 locals=0 instructions=6 bytes=14
0000 FUNC 0 ; add
0003 CONST 0 ; 1
0006 CONST 1 ; 2
0009 CALL 2
0012 PRINT
0013 HALT

chunk add params=2 locals=2 instructions=4 bytes=8
0000 GET_LOCAL 0 ; a
0003 GET_LOCAL 1 ; b
0006 ADD
0007 RETURN_VALUE
```

Each chunk has its own constant pool and its offsets start at `0000`. A function-typed parameter is called like any other value:

```text
bytecode
fn inc(n: int) -> int {
  return n + 1;
}
fn apply(g: fn(int) -> int, x: int) -> int {
  return g(x);
}
print apply(inc, 1);
```

```text
chunk <main> params=0 locals=0 instructions=6 bytes=14
0000 FUNC 1 ; apply
0003 FUNC 0 ; inc
0006 CONST 0 ; 1
0009 CALL 2
0012 PRINT
0013 HALT

chunk inc params=1 locals=1 instructions=4 bytes=8
0000 GET_LOCAL 0 ; n
0003 CONST 0 ; 1
0006 ADD
0007 RETURN_VALUE

chunk apply params=2 locals=2 instructions=4 bytes=10
0000 GET_LOCAL 0 ; g
0003 GET_LOCAL 1 ; x
0006 CALL 1
0009 RETURN_VALUE
```

### Implicit returns

- A function **without** a return type always ends with an implicit `RETURN`, even if its last statement is already `return;`. Stage 16's optimiser removes it when it is redundant.
- A function **with** a return type gets nothing at the end: flow analysis already guaranteed that every path returns. If its last statement is an `if/else` whose branches return, the then branch's `JUMP` points to the end of the chunk and never runs. That is what unoptimised code looks like; stage 16 removes it.

### How to implement it

1. Walk the functions in order and create a chunk for each, with its own pool and its own slot counter. Reserve the parameter slots first.
2. When compiling a name, look at its declaration: for a function, emit `FUNC` with its number; for a parameter or variable, `GET_LOCAL`.
3. To decide whether an expression statement gets a `POP`, use the type computed in stage 7: a call to a function without a return type leaves nothing on the stack.
4. Store the line of each call's `(` in its `CALL` instruction: the VM shows it in error traces.

### Test locally

```sh
printf 'bytecode\nfn log(n: int) {\n  print n;\n}\nlog(1);\n' | ./.shipcode/app
```

`<main>` must contain `FUNC 0 ; log`, `CONST 0 ; 1`, `CALL 1`, and `HALT`, with no `POP`; the `log` chunk ends with `RETURN`.

### When something fails

- **Parameters show up as new locals**: reserve their slots before compiling the body.
- **The `FUNC` number is wrong**: number functions by declaration order, not by order of use.
- **An extra `POP` follows a call without a return type**: check the expression's type.
- **The final `RETURN` is missing in a function that already ends with `return;`**: unoptimised, it is always emitted.

### Acceptance criteria

- ✅ Compiles a function into its own chunk and calls it with `FUNC` and `CALL`.
- ✅ Prints `<main>` first and numbers functions in source order.
- ✅ Functions without a return type end with an implicit `RETURN`.
- ✅ Only calls that return a value are followed by `POP`.
- ✅ Parameters take the first slots and locals follow.
- ✅ `FUNC` pushes a function value that `CALL` can invoke and `PRINT` can print.
- ✅ Calls a function received as a parameter.
- ✅ A function can refer to its own number (recursion).
- ✅ Unoptimised code keeps the jump after a returning branch.
