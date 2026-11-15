## Flow analysis

Your compiler already knows what each name refers to and the type of each expression. One question remains that types do not answer: **which paths can execution take?** Flow analysis walks those paths to detect three problems: reading a variable that might have no value, a function that can finish without returning anything, and code that never runs. The new `check` mode runs **every** semantic phase and prints `ok` when the program is valid.

### Mental model: two facts per program point

While you walk the statements in order, keep two facts:

- **alive**: whether execution can reach this point.
- **assigned**: the set of variables that have a value on **every** path reaching this point. It is Java's [definite assignment](https://docs.oracle.com/javase/specs/jls/se21/html/jls-16.html "Java's rule guaranteeing that a variable has a value before it is read"), simplified.

Rules per statement:

| Statement                     | Effect                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `let x = e;`                  | check uses in `e`; `x` becomes assigned                                                                                                 |
| `let x: T;`                   | `x` exists but is **not** assigned                                                                                                      |
| `x = e;`                      | check `e` first; then `x` becomes assigned                                                                                              |
| `print e;`, `e;`              | check uses in `e`                                                                                                                       |
| `return ...;` (in a function) | check the value; afterwards the point is **not** alive                                                                                  |
| block                         | its statements in order                                                                                                                 |
| `if c A else B`               | check `c`; analyse A and B from the same state; alive if any branch is still alive; assigned = intersection of the branches still alive |
| `if c A` without else         | as if B were an empty block                                                                                                             |
| `while c A`                   | check `c`; analyse A; **after** the loop the state is the one before the loop (it may run zero times)                                   |

Key points:

- **Conditions are not evaluated.** `if true` and `while true` are treated like any other condition. So a function whose only `return` is inside `while true { ... }` still reports a missing return.
- A branch that is no longer alive **does not restrict** the intersection: in `if c { x = 1; } else { return 0; }`, after the `if` the variable `x` is assigned.
- Parameters are always assigned. Function names are not variables.
- A top-level `return` is already a stage 6 error; flow analysis treats it as if it were not there, so errors do not pile up.

### The three errors

| Situation                                                           | Message                                      | Position                    |
| ------------------------------------------------------------------- | -------------------------------------------- | --------------------------- |
| Reading a variable that is not in _assigned_                        | `use of possibly uninitialized variable 'x'` | each use                    |
| A function with a return type is still alive at the end of its body | `missing return in function 'f'`             | the function name           |
| A statement at a point that is no longer alive                      | `unreachable code`                           | the statement's first token |

Only the **first** unreachable statement of each block is reported; the rest of that block is not analysed.

```text
check
let c = true;
let x: int;
if c {
  x = 1;
}
print x;
```

```text
6:7: error: use of possibly uninitialized variable 'x'
```

```text
check
fn f(c: bool) -> int {
  if c {
    return 1;
  } else {
    return 2;
  }
  print 3;
}
```

```text
7:3: error: unreachable code
```

And a valid program:

```text
check
fn f(c: bool) -> int {
  let x: int;
  if c {
    x = 1;
  } else {
    return 0;
  }
  return x;
}
```

```text
ok
```

### The `check` mode runs everything

`check` runs names, types, and flow. If any phase has errors it reports them (exit code 65); otherwise it prints `ok`. For example, `let b = true; print b + 1;` in `check` mode reports `2:9: error: operator '+' cannot be applied to bool and int`. From now on, `bytecode` and `run` also run flow analysis before generating code.

### How to implement it

1. Represent the state as `(alive, assigned)`. For a branch, copy the set, analyse, and combine at the end.
2. You need the stage 6 annotations: a use of `x` must know **which** declaration `x` is, because an inner and an outer variable with the same name are different.
3. Analyse each function separately, starting alive with its parameters assigned. At the end of its body, if it is still alive and has a return type, report `missing return`.
4. When walking a block, ask before each statement whether the point is still alive. If not, report `unreachable code` on it and stop walking that block.

### Test locally

```sh
printf 'check\nlet x: int;\nprint x;\n' | ./.shipcode/app; echo "exit: $?"
```

It must report `2:7: error: use of possibly uninitialized variable 'x'` on stderr and exit with 65.

### When something fails

- **`while true { return 1; }` is accepted without a final `return`**: do not evaluate conditions.
- **A variable assigned only inside a loop counts after it**: the loop may not run at all.
- **`x = x + 1;` reports nothing when `x` has no value**: check the right-hand side before marking `x`.
- **An `if` whose branches return leaves the following code alive**: alive = then branch alive **or** else branch alive.

### Acceptance criteria

- ✅ A valid program prints `ok`.
- ✅ Assigning in both branches initialises the variable.
- ✅ A branch that returns does not block initialisation.
- ✅ An `else if` chain where every branch returns is complete.
- ✅ Reports reading a variable that was never assigned.
- ✅ An `if` without else does not guarantee initialisation.
- ✅ A loop may run zero times.
- ✅ The right-hand side is checked before the assignment.
- ✅ Reports a function that can reach its end without returning, also with `while true`.
- ✅ Reports the first statement after `return` and after an `if` whose branches all return.
- ✅ `check` also reports name and type errors.
