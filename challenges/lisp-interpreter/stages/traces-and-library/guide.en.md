## Your language is complete; now make it pleasant to use

Your interpreter has closures, tail calls, and macros. Two things are missing
before it feels like a real language: a **standard library**, and **error
messages that say where** an error happened. This stage adds both, and they
meet in an interesting place: the library is written in Lisp, so its procedures
appear in error traces like any user procedure.

## The prelude: a library written in Lisp

Before evaluating the program, the interpreter evaluates the following
**prelude** in the global frame, without printing anything. Copy it verbatim
into your interpreter (as a string) and run it with your own reader and
evaluator. Its exact text is part of the contract, because it determines
procedure names and trace lines.

```lisp
(define (foldl f acc xs)
  (if (null? xs)
      acc
      (foldl f (f acc (car xs)) (cdr xs))))

(define (map f xs)
  (if (null? xs)
      '()
      (cons (f (car xs)) (map f (cdr xs)))))

(define (filter keep? xs)
  (cond ((null? xs) '())
        ((keep? (car xs)) (cons (car xs) (filter keep? (cdr xs))))
        (else (filter keep? (cdr xs)))))

(define (reverse xs)
  (foldl (lambda (acc x) (cons x acc)) '() xs))

(define (append xs ys)
  (foldl (lambda (acc x) (cons x acc)) ys (reverse xs)))

(define (length xs)
  (foldl (lambda (n x) (+ n 1)) 0 xs))
```

These are ordinary compound procedures: `map` prints as `#<procedure:map>`,
while `car` is still `#<builtin:car>`. A program may redefine any of them. The
prelude only uses what you built in stages 4 to 9, so if it fails to load,
an earlier feature is incomplete.

```lisp
(map (lambda (x) (* x x)) '(1 2 3))
(filter (lambda (x) (> x 1)) '(1 2 3))
(foldl + 0 '(1 2 3 4))
```

```text
(1 4 9)
(2 3)
10
```

## Raising errors from programs

| Name    | Arguments                 | Effect                                                                                                            |
| ------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `error` | a string, then any values | raises a runtime error; the message is the string followed by each value in **written form**, separated by spaces |

`(error "cannot divide" 1 "by zero")` raises `error: cannot divide 1 "by zero"`.
A first argument that is not a string is a type error:
`error: error: expected string, got oops`.

## Traces

From this stage on, the runtime error report on stderr continues after the
`error:` line with the **trace**: one line per active frame, innermost first,
and a final line for the top-level form.

```text
error: <message>
  at <label>
  …
  at top level (line <N>)
```

Each frame line has two spaces, `at`, and the procedure's label (its name, or
`lambda`). `N` is the line where the top-level form being evaluated begins
(the line of its first token). Earlier stages only checked the first line, so
all of their tests keep passing.

```lisp
(define (inv x) (/ 1 x))
(define (inv-all xs) (map inv xs))

(inv-all '(1 2 0))
```

```text
error: /: division by zero
  at inv
  at map
  at map
  at map
  at top level (line 4)
```

### Which frames are active

- A frame is added when a compound procedure starts running, including prelude
  procedures and `lambda`s, and removed when it returns normally.
- A call in **tail position replaces** the frame of the procedure whose body
  makes it (stage 9). With no procedure running (directly in a top-level form)
  there is nothing to replace, so the frame is added.
- Builtins never have frames. The procedure that `apply` calls gets a new frame:
  that call is never a tail call.
- A macro's procedure gets a frame, labelled with the macro's name, while it
  computes the expansion; the expansion itself runs without it.
- An arity error is raised before the callee starts, so the callee does not
  appear in the trace.

In the example, `inv-all` calls `map` in tail position, so `map` replaces it.
Each level of `map` calls itself inside `cons`, which is not a tail call, so
three `map` frames stay active until `inv` fails. Compare a tail loop with a
non-tail recursion:

```lisp
(define (f n) (if (= n 0) (car '()) (f (- n 1))))
(f 3)
```

```text
error: car: expected non-empty list, got ()
  at f
  at top level (line 2)
```

```lisp
(define (g n) (if (= n 0) (car '()) (+ 1 (g (- n 1)))))
(g 2)
```

```text
error: car: expected non-empty list, got ()
  at g
  at g
  at g
  at top level (line 2)
```

An error raised directly by a top-level form has only the last line, for
example `(car '())` alone gives `  at top level (line 1)` after the message.

## How to approach it

- Keep your own stack of frame labels in the interpreter, separate from the
  host's call stack. Push when a compound procedure starts, overwrite the top
  entry on a tail call that happens inside a running procedure, and pop on a
  normal return.
- When an error propagates, the host unwinds; make sure your frame stack still
  describes the moment of the error. Either do not pop while an error is
  propagating, or copy the stack when the error is raised.
- Clear the stack before each top-level form, and remember each form's starting
  line from the reader (stage 2).
- Load the prelude with the same `read` + `evaluate` path as the program. Do
  not reimplement `map` and friends as builtins: their names and frames would
  be wrong.

## Try it locally

```sh
printf "(define (inv x) (/ 1 x))\n(map inv '(1 0))\n" | python3 main.py; echo "exit=$?"
```

stderr shows the error line, `at inv`, two `at map` lines, and
`at top level (line 2)`; then `exit=1`.

## When a test fails

- **`map` printed `#<builtin:map>`:** load the prelude as Lisp code.
- **A trace shows `f` four times for a tail loop:** tail calls must replace the
  frame instead of pushing.
- **`inv-all` appears in the trace:** its call to `map` is in tail position.
- **The trace is empty or lists only `top level`:** your stack was unwound
  before you printed it.
- **The callee of an arity error appears:** check arity before adding the frame.
- **The line number is off:** use the line of the form's first token, counting
  blank and comment lines.
- **The irritant `"by zero"` lost its quotes:** irritants use written form; only
  the message string is printed raw.

## Acceptance criteria

- [ ] Provides map, filter, foldl, reverse, append, and length.
- [ ] Prelude procedures are Lisp procedures, not builtins.
- [ ] User code can redefine a prelude procedure.
- [ ] An error outside procedures shows only the top-level frame.
- [ ] Error reports a message followed by written values.
- [ ] Rejects error without a string message.
- [ ] Lists the active frames innermost first, including the prelude.
- [ ] A tail call replaces its caller's frame.
- [ ] Non-tail calls stay on the trace.
- [ ] Shows anonymous procedures and macro transformers as frames.
- [ ] An arity error is raised before the callee gets a frame.
- [ ] The procedure called through apply gets its own frame.
- [ ] The top-level frame gives the line where the form starts.
