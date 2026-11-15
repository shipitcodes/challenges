## Measurable optimisations

Your compiler and VM already run any Mini program. The last stage makes them **better** without changing what they do: an optimiser that rewrites the tree before code generation, and a generator that avoids useless instructions. It is enabled with `-O`: the `bytecode -O` and `run -O` modes. Without `-O`, everything stays exactly as before, and the earlier tests check that. The effect is **measured** in each chunk header: `instructions=` and `bytes=` go down.

```chart
type: bar
title: Total instructions without and with -O in three tests
unit: instructions
folding without -O: 15
folding with -O: 7
pruning without -O: 19
pruning with -O: 5
dead code without -O: 12
dead code with -O: 6
```

### The pipeline with `-O`

1. Run every checking phase **unchanged** (errors are reported the same way with or without `-O`).
2. Rewrite the tree with rules 1 to 3.
3. Generate code from the rewritten tree with the stage 13 rules, plus the omissions of rule 4. Slots and `locals=` are computed on the rewritten tree.

### Rule 1: constant folding

[Constant folding](https://en.wikipedia.org/wiki/Constant_folding "Computing at compile time the operations whose operands are already known") walks each expression bottom-up:

- `-` on an integer literal and `!` on a boolean literal become a literal.
- A binary operator with **two integer literals** is computed with the 32-bit arithmetic of stage 14. Comparisons produce a boolean. `==` and `!=` between two boolean literals are folded too.
- **Exception**: `/` and `%` with a literal `0` divisor are **not** folded; the error must happen at run time, on its line.
- `&&` and `||` with a literal **left** operand: `true && e` → `e`, `false && e` → `false`, `true || e` → `true`, `false || e` → `e`. This respects short-circuiting: `e` would not have been evaluated anyway. With the literal on the right (`x && true`) nothing is simplified.

```text
bytecode -O
print 2 * 3 + 4;
print -(5);
print !(1 < 2);
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=11
0000 CONST 0 ; 10
0003 PRINT
0004 CONST 1 ; -5
0007 PRINT
0008 FALSE
0009 PRINT
0010 HALT
```

A folded integer may be negative and enters the pool like any constant.

### Rule 2: branch pruning

After folding the condition:

- `if true { A } else { B }` → the block `A`. `if false { A } else { B }` → the else branch (a block or another `if`, also optimised). `if false { A }` without else disappears.
- `while false { ... }` disappears.
- `while true { A }` stays, but see rule 4.

### Rule 3: dead statements

In every block, every function body, and the top level, statements that follow one that **cannot complete normally** are removed: a `return`, a block containing one, or an `if` with else whose two branches cannot complete. A `while` can always complete (conditions are not evaluated, as in stage 8). The rule applies after pruning, so `if true { return 1; }` makes what follows dead.

### Rule 4: useless jumps and returns

- In an `if/else`, if the then branch cannot complete normally, the `JUMP` over the else branch is not emitted.
- In a function without a return type, the final implicit `RETURN` is omitted when the body cannot complete normally.
- A `while` whose condition is the literal `true` compiles as its body plus a `JUMP` to the start, with no condition and no `JUMP_IF_FALSE`.

```text
bytecode -O
fn pick(c: bool) -> int {
  if c {
    return 1;
  } else {
    return 2;
  }
}
print pick(true);
```

```text
chunk <main> params=0 locals=0 instructions=5 bytes=9
0000 FUNC 0 ; pick
0003 TRUE
0004 CALL 1
0007 PRINT
0008 HALT

chunk pick params=1 locals=1 instructions=6 bytes=14
0000 GET_LOCAL 0 ; c
0003 JUMP_IF_FALSE 0010
0006 CONST 0 ; 1
0009 RETURN_VALUE
0010 CONST 1 ; 2
0013 RETURN_VALUE
```

Without `-O`, the then branch ends with `JUMP 0017`, a jump to the end of the chunk that never runs (stage 13); with `-O` it is gone. These rules do not remove all unreachable code: after a `while true` that only exits through `return`, the next statement stays because, for the rules, a `while` can complete.

### `run -O`

It runs the optimised code on the same VM. Output, errors, and traces must be **identical** to those of `run`: `DIV`, `MOD`, and `CALL` instructions keep the line of their operator or their `(`. That is the guarantee of any optimiser: the program looks the same from the outside.

### How to implement it

1. Write the optimiser as a function that takes the tree and returns a **new** tree; do not modify the original. That way `bytecode` and `bytecode -O` share everything else.
2. `fold(expr)`: fold the children first, then check whether the node now has literals.
3. `can_complete(stmt)` is a small recursive function; rules 3 and 4 use it.
4. Pass an `optimise` flag to the generator only for the omissions of rule 4.

### Test locally

```sh
printf 'bytecode -O\nif 1 > 2 { print 0; } else { print 1; }\n' | ./.shipcode/app
printf 'run -O\nprint 10 / (5 - 5);\n' | ./.shipcode/app; echo "exit: $?"
```

The first must reduce to `CONST 0 ; 1`, `PRINT`, `HALT`. The second must fail with `division by zero` on line 1 and exit code 70.

### When something fails

- **`print 10 / 0;` fails at compile time**: do not fold divisions by zero.
- **`x && true` becomes `x`**: only simplify with the literal on the left.
- **`locals=` does not drop after pruning**: compute slots on the optimised tree.
- **`bytecode` without `-O` changed**: the optimiser runs only with `-O`.
- **`run -O` shows another line in the trace**: a folded node must not change the line of a surviving `DIV` or `CALL`.

### Acceptance criteria

- ✅ Folds constant expressions into a single instruction.
- ✅ Folding uses the same 32-bit wrapping as the VM.
- ✅ Division by a constant zero is left for run time.
- ✅ Simplifies `&&` and `||` when the left operand is constant.
- ✅ Keeps only the branch a constant condition selects and removes `while false`.
- ✅ `while true` compiles without evaluating the condition.
- ✅ Removes the jump after a branch that returns.
- ✅ Omits the implicit `RETURN` when the body cannot reach its end.
- ✅ Removes statements after a pruned branch that returns.
- ✅ Optimised code prints the same output and keeps runtime error lines.
- ✅ Without `-O` the output stays unoptimised.
