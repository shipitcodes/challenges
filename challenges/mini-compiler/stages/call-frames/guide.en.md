## Call frames

Your VM runs the complete main program. Now it runs **calls**: each call opens a [call frame](https://en.wikipedia.org/wiki/Call_stack#Structure "The record of an active call: which function runs, where it is, and where its variables start") that isolates that execution's parameters and variables and remembers where to return. With it, recursion, mutual recursion, and first-class functions all work.

### Mental model: windows over one stack

A frame stores three things: **which chunk** runs, **its `ip`**, and **its base**, the stack index where its slot 0 starts. Every frame shares the same value stack.

```mermaid
---
title: The stack during add(1, 2) called from main
---
flowchart LR
  subgraph main["main frame (base 0)"]
    m0["slot 0"]
    mf["fn add"]
  end
  subgraph add["add frame (base = index of a)"]
    a["slot 0: a = 1"]
    b["slot 1: b = 2"]
    t["temporaries"]
  end
  m0 --- mf --- a --- b --- t
```

Mini's calling convention:

1. The caller pushes the function, then the arguments in order, and executes `CALL n`.
2. `CALL n` finds the function `n` positions below the top. The new frame's base is the position of the first argument: the arguments **already are** slots `0` to `n - 1`. Reserve `locals - params` more slots and start at byte `0` of the called chunk.
3. `RETURN_VALUE` pops the result, truncates the stack to **below the function** (base − 1), pushes the result, and returns to the previous frame, which continues after its `CALL`.
4. `RETURN` does the same without a result.

Function values compare by identity (`f == inc` is `true` when they are the same function), and `print` shows them as `<fn name>`.

### Evaluation order

Operands are evaluated left to right, and so are arguments; the called function is evaluated before its arguments. With functions that print, the order becomes visible:

```text
run
fn trace(n: int) -> int {
  print n;
  return n;
}
print trace(1) + trace(2) * trace(3);
```

```text
1
2
3
7
```

`false && f()` and `true || f()` do not call `f`: the jumps of stage 12 already guarantee it.

### Traces and stack overflow

A runtime error prints one line per active frame, innermost first. Each line names the function and the source line: for the frame that failed, the line of the failing operator; for the others, the line of the `(` of the call in progress.

```text
run
fn divide(a: int, b: int) -> int {
  return a / b;
}
fn average(total: int, count: int) -> int {
  return divide(total, count);
}
print average(10, 2);
print average(10, 0);
```

stdout: `5`. stderr:

```text
runtime error: division by zero
  at divide (line 2)
  at average (line 5)
  at <main> (line 8)
```

At most **256 frames** may be active, counting `<main>`. A `CALL` executed when 256 are already active fails with `runtime error: stack overflow` and the trace of all 256 frames; the innermost frame's line is that of the `CALL` that could not run. So `<main>` plus 255 nested calls works, and one more call is an overflow.

### How to implement it

1. Replace the loose `ip` and base with a stack of frames. The current instruction always comes from the top frame.
2. Implement `CALL`, `RETURN_VALUE`, and `RETURN` with the convention above. Check the limit **before** creating the frame.
3. For the trace, each frame must know which instruction it is executing: store the current instruction's offset, or derive the `CALL` offset from the saved `ip`.
4. Do not use your language's recursion to run Mini calls: the VM remains a single loop.

### Test locally

```sh
printf 'run\nfn fact(n: int) -> int {\n  if n <= 1 { return 1; }\n  return n * fact(n - 1);\n}\nprint fact(10);\n' | node src/index.ts
```

It must print `3628800`.

### When something fails

- **One parameter holds another's value**: the frame base is the position of the **first** argument.
- **Garbage remains on the stack after returning**: truncate to base − 1 so the function is removed too.
- **`fact(13)` is not `1932053504`**: multiplication must wrap (stage 14).
- **The trace shows the wrong line in outer frames**: use the `CALL` line, not the next instruction's.
- **The overflow happens one call early or late**: count `<main>` as a frame.

### Acceptance criteria

- ✅ Calls a function and uses its result.
- ✅ Recursion works and `fact(13)` wraps around.
- ✅ Runs a doubly recursive function and functions that call each other.
- ✅ Changing a parameter or a local does not affect the caller.
- ✅ Operands and arguments are evaluated left to right.
- ✅ Passes, returns, stores, compares, and prints functions.
- ✅ A bare `return` leaves the loop and the function.
- ✅ Short-circuit operators skip the right-hand call.
- ✅ A runtime error prints one line per active frame.
- ✅ 255 nested calls plus `<main>` fit in 256 frames.
- ✅ The 257th frame is a stack overflow.
