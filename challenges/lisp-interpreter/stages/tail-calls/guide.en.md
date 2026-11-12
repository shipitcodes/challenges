## Your procedures work; now make loops possible

This language has no `while` or `for`. Iteration is written as recursion: a
procedure that calls itself with new arguments as its last action.

```lisp
(define (count-down n) (if (= n 0) 'done (count-down (- n 1))))
(count-down 100000)
```

```text
done
```

With the evaluator from the previous stages, this program probably crashes.
Each Lisp call nests a few calls of your `evaluate` function inside the host
language, so 100,000 iterations need hundreds of thousands of host frames:
Python raises `RecursionError` and JavaScript `RangeError` long before that.
In this stage you make such loops run in **constant host stack**, which is what
[proper tail calls](https://en.wikipedia.org/wiki/Tail_call "A call made as the last action of a procedure, which can reuse the caller's frame")
mean in Scheme and in this dialect.

## Tail position

An expression is in **tail position** when its value becomes, unchanged, the
value of the procedure call that contains it: nothing is left to do after it.
In this language the tail positions are:

| Form                  | Tail position, when the form itself is in tail position |
| --------------------- | ------------------------------------------------------- |
| a procedure body      | the last expression                                     |
| `(if test then else)` | `then` and `else`                                       |
| `(cond …)`            | the last expression of the chosen clause                |
| `(and …)`, `(or …)`   | the last operand                                        |
| `(begin …)`           | the last expression                                     |
| `(let (…) body …)`    | the last body expression                                |

Everything else is **not** in tail position: operands of a call, the test of an
`if` or of a `cond` clause, `let` initializers, earlier body expressions, and
the call that `apply` makes. In `(+ 1 (f x))` the call to `f` is not a tail
call, because `+` still has work to do with its result.

```mermaid
---
title: Which calls are tail calls in this procedure
---
flowchart TD
  body["(define (loop n acc) …)"] --> ifn["(if (= n 0) acc (loop (- n 1) (+ acc n)))"]
  ifn --> test["test (= n 0): not tail"]
  ifn --> thenb["acc: tail"]
  ifn --> elseb["(loop …): tail call"]
  elseb --> ops["operands (- n 1), (+ acc n): not tail"]
```

## The requirement

- A program may make any number of calls in tail position without growing the
  host stack. The tests run loops of 50,000 and 100,000 iterations, through
  every tail position in the table, including mutual recursion between two
  procedures.
- Calls that are not in tail position still nest normally: pending work is kept
  and finishes later. Tests never keep more than 100 non-tail calls pending.
- Results, output order, and errors are exactly as before; only the stack use
  changes. An error raised after 100,000 tail calls is reported like any other.

Each test in this stage has 20 seconds. A reasonable tree-walking interpreter
finishes these loops in a few seconds at most, even in Python; if you are close
to the limit, look for environments or lists copied on every call.

## How to approach it

The usual technique turns the evaluator's tail recursion into a loop. Instead of
**returning the result of evaluating** the expression in tail position, replace
the current expression (and, for calls, the current environment) and loop again:

```text
evaluate(expr, env):
  loop:
    …
    if expr is (if test then else):
      expr = then if truthy(evaluate(test, env)) else else   # no recursion
      continue
    …
```

For a call to a compound procedure: evaluate the operator and operands as
usual (those are nested calls), bind the new frame, evaluate every body
expression except the last one with nested calls, then set `expr` to the last
body expression and `env` to the new frame, and loop. Do the same for every row
of the tail-position table. Builtins still return a value directly.

An alternative is a [trampoline](<https://en.wikipedia.org/wiki/Trampoline_(computing)> "A loop that repeatedly calls functions that return the next step to run"):
return a "pending tail call" object to a driver loop. Either way, raising the
host recursion limit is not a solution: it only moves the crash.

Keep track of which call frame is running, even if it does not print anything
yet: in stage 11 errors show a trace of active procedures, and a tail call
**replaces** its caller there instead of adding to it.

## Try it locally

```sh
printf "(define (count-down n) (if (= n 0) 'done (count-down (- n 1))))\n(count-down 100000)\n" | python3 main.py
```

## When a test fails

- **`RecursionError`, `Maximum call stack size exceeded`, or a crash:** some
  tail position still recurses. Try each form from the table in a 100,000-step
  loop to find which one.
- **Only the `cond`, `and`/`or`, or `let` version fails:** that form evaluates
  its last expression with a nested call instead of looping.
- **The loop with an internal `define` fails:** the last body expression must
  loop, even when earlier body expressions exist.
- **`(build 10)` returned the wrong list:** a non-tail call was treated as a
  tail call, and the pending `cons` was lost.
- **Timeouts:** look for copying of frames or argument lists on each
  iteration.

## Acceptance criteria

- [ ] Counts down 100,000 tail calls without growing the stack.
- [ ] Sums 1..100,000 with an accumulator.
- [ ] Mutual tail recursion runs 100,000 deep.
- [ ] Treats the end of a cond clause as tail position.
- [ ] Treats the last operand of and/or as tail position.
- [ ] Treats the ends of let and begin as tail position.
- [ ] Keeps the last body expression in tail position.
- [ ] Runs a tail loop that calls a closure on each step.
- [ ] Ordinary recursion still builds results after returning.
- [ ] Keeps the order of output inside a tail loop.
- [ ] Reports an error raised after 100,000 tail calls.
