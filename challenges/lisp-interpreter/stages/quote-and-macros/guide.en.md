## Your code is data; now let programs write code

Since stage 2 your reader has produced ordinary data, and since stage 4 `quote`
has handed that data to programs. This stage closes the loop: programs build
code with **quasiquote** templates and define **macros**, procedures that run on
unevaluated code and return new code for the evaluator to run in its place.

## Quasiquote: templates with holes

`` `d `` (that is, `(quasiquote d)`) works like `quote`, except that parts of
the template can be computed:

- `,e` (`(unquote e)`) is replaced by the value of `e`.
- `,@e` (`(unquote-splicing e)`), as an element of a list, is replaced by the
  **elements** of the value of `e`, which must be a list.

```lisp
(define xs '(1 2))
`(0 ,@xs 3)
`(sum ,(+ 1 2) (nested ,(car xs)))
```

```text
(0 1 2 3)
(sum 3 (nested 1))
```

The template is processed from left to right, and errors are reported when they
are reached:

| Situation                                          | Message                                  |
| -------------------------------------------------- | ---------------------------------------- |
| `,@` of a value that is not a list                 | `unquote-splicing: expected list, got 2` |
| `,@` used as the whole template, not inside a list | `malformed unquote-splicing`             |
| `(unquote)` or `(unquote a b)` inside a template   | `malformed unquote`                      |
| `quasiquote` without exactly one operand           | `malformed quasiquote`                   |

A simplification compared with Scheme: quasiquotes **do not nest**. A
`quasiquote` inside a template is processed like any other list, so its
`unquote`s are evaluated too. Outside a template, `unquote` and
`unquote-splicing` are not special: `,x` alone is a call to an unbound symbol.

## Macros

`(defmacro name (param …) body …)` binds `name`, in the current frame, to a
**macro**. Its parameter list follows the rules of `lambda`, including `&rest`.
Its value is void, and the macro prints as `#<macro:name>`.

When the evaluator meets a list whose first element is a symbol bound to a
macro, it **expands** it:

1. Call the macro's procedure with the **unevaluated** operands as arguments
   (they are data: symbols, lists, numbers…). The usual arity check applies,
   labelled with the macro's name: `two: arity mismatch: expected 2, got 1`.
2. The value it returns is new code. Evaluate that code **in place of** the
   original form, in the caller's environment and in the same position. If the
   macro use was in tail position, so is its expansion (stage 9 still holds).

```mermaid
---
title: Expanding (when (> 3 1) (display "yes ") 'done)
---
flowchart LR
  use["(when (> 3 1) ...)"] -->|"call the macro with unevaluated operands"| exp["(if (> 3 1) (begin ...) #f)"]
  exp -->|"evaluate in place of the original form"| val["yes done"]
```

```lisp
(defmacro when (test &rest body) `(if ,test (begin ,@body) #f))
(when (> 3 1) (display "yes ") 'done)
(when (< 3 1) (car '()))
```

```text
yes done
#f
```

The second use never evaluates `(car '())`: the expansion's `if` skips it. A
procedure could not do that, because a call evaluates every operand first. That
is the essential difference between macros and functions.

Expansion happens **every time the form is evaluated**, at run time. A macro
whose body prints something prints it on each evaluation of the form, and
defining a procedure that uses the macro expands nothing yet. Special forms are
recognized before macros, so a macro cannot replace `if` or `define`.

A malformed `defmacro` (no name symbol, no parameter list, invalid parameters,
or no body) is `error: malformed defmacro`.

## Builtins for macros

| Name            | Arguments | Value                                                                                                                                       |
| --------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `macroexpand-1` | 1 form    | if the form is a list whose first element names a macro **in the global frame**, the result of expanding it once; otherwise the form itself |
| `gensym`        | none      | a fresh symbol named `#:g1`, then `#:g2`, `#:g3`… counting from 1 in each run                                                               |

```lisp
(defmacro swap! (a b) `(let ((tmp ,a)) (set! ,a ,b) (set! ,b tmp)))
(macroexpand-1 '(swap! x y))
(macroexpand-1 '(+ 1 2))
```

```text
(let ((tmp x)) (set! x y) (set! y tmp))
(+ 1 2)
```

`macroexpand-1` expands only one step; a recursive macro shows its own name
again in the result. `gensym` solves **variable capture**: a macro that
introduces a variable such as `tmp` could clash with a variable of the same name
in the user's code. A symbol from `gensym` cannot be written in a program
(`#:` is not valid syntax), so it can never clash. Gensyms are equal only to
themselves.

## How to approach it

- Add a macro value that wraps a compound procedure. Your printer, `defmacro`,
  and the evaluator's list case must know about it.
- In the evaluator, after checking special forms: if the head is a symbol bound
  to a macro, call its procedure with the operands **as they are**, then
  continue the evaluation loop with the result. Do not evaluate the expansion
  with a nested call, or tail calls through macros will grow the stack again.
- Write quasiquote as a small recursive function over the template. Splicing is
  handled by the list case: it inspects each element before recursing.
- Keep one `gensym` counter per run of the interpreter.

## Try it locally

```sh
printf '(defmacro when (test &rest body) `(if ,test (begin ,@body) #f))\n(when #t (display "yes ") 1)\n' | python3 main.py
```

Expected output: `yes 1`.

## When a test fails

- **The argument of a macro was evaluated:** pass the operands as data, before
  any evaluation.
- **A macro printed `(if …)` instead of a value:** you returned the expansion
  instead of evaluating it.
- **`[expand]` printed once instead of twice:** expand every time the form is
  evaluated, without caching.
- **`` `(,@xs) `` printed `((1 2))`:** splice the elements, do not insert the
  list.
- **The 50,000-step loop with `my-if` crashed:** evaluate the expansion in tail
  position.
- **`(my-or2 #f v)` printed `#f`:** the macro captured the user's `v`; the
  test's macro uses `gensym`, so check that each `gensym` call returns a new
  symbol.

## Acceptance criteria

- [ ] Quasiquote evaluates unquoted parts of a template.
- [ ] Unquote-splicing inserts the elements of a list.
- [ ] A template without unquote behaves like quote.
- [ ] A macro receives its arguments as unevaluated code.
- [ ] Defines when with a `&rest` body.
- [ ] A macro can skip an argument that a function would evaluate.
- [ ] Macroexpand-1 shows a single expansion step.
- [ ] Evaluates the expansion where the macro was used.
- [ ] Expands a macro each time its form is evaluated.
- [ ] Expands a recursive macro step by step.
- [ ] Uses gensym to avoid capturing the caller's variables.
- [ ] Keeps tail position through a macro expansion.
- [ ] Rejects splicing a value that is not a list.
- [ ] Checks macro arity like a procedure.
- [ ] Rejects a defmacro without a parameter list.
