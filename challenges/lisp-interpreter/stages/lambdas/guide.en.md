## You can call builtins; now let programs define procedures

Your interpreter calls builtins and controls evaluation with special forms. Now
programs create their own procedures with `lambda`. A user procedure is a value
like any other: it can be bound with `define`, passed to another procedure, or
returned. This stage covers creating and calling them; the next one explores
what they capture.

## `lambda` creates a compound procedure

```lisp
((lambda (x) (* x x)) 5)
```

```text
25
```

`(lambda (param …) body …)` does not run anything. It returns a **compound
procedure** that remembers three things: its parameter list, its body (one or
more expressions), and the environment in which the `lambda` was evaluated.

Calling a compound procedure:

1. The call itself works as in stage 5: operator, then operands from left to
   right.
2. Check the arity.
3. Create a **new frame** whose parent is the procedure's remembered
   environment, and bind each parameter to its argument.
4. Evaluate the body expressions in order in that frame; the call's value is the
   value of the last one.

```mermaid
---
title: Calling (square 6)
---
flowchart LR
  call["call frame: x = 6"] -->|parent| def["environment where square was created (global)"]
```

The body runs on **every call**, never when the procedure is defined, and names
in the body are looked up at that moment. That is why recursion works: when
`fact` runs, `fact` is already bound in the global frame.

```lisp
(define (fact n) (if (= n 0) 1 (* n (fact (- n 1)))))
(fact 18)
```

```text
6402373705728000
```

## The define shorthand and procedure names

`(define (name param …) body …)` is shorthand for
`(define name (lambda (param …) body …))`, and it gives the procedure the name
`name`. More generally, when `define` binds a compound procedure that has no
name yet, the procedure takes that name. A procedure that already has a name
keeps it, and `let` never names anything.

| Value                        | Printed as            |
| ---------------------------- | --------------------- |
| named compound procedure     | `#<procedure:square>` |
| anonymous compound procedure | `#<procedure>`        |
| builtin                      | `#<builtin:car>`      |

```lisp
(lambda (x) x)
(define id (lambda (x) x))
id
(let ((f (lambda () 1))) f)
```

```text
#<procedure>
#<procedure:id>
#<procedure>
```

## Parameters, `&rest`, and arity

A parameter list contains distinct symbols. It may end with `&rest name`: the
procedure then accepts any number of extra arguments, and `name` is bound to a
new list of them (possibly empty).

```lisp
(define (first-and-more x &rest more) (list x more))
(first-and-more 1)
(first-and-more 1 2 3)
```

```text
(1 ())
(1 (2 3))
```

Arity errors use the procedure's **label**: its name, or `lambda` when it is
anonymous. They are raised before the new frame exists.

| Situation           | Message                                                    |
| ------------------- | ---------------------------------------------------------- |
| fixed parameters    | `pair: arity mismatch: expected 2, got 1`                  |
| anonymous procedure | `lambda: arity mismatch: expected 1, got 0`                |
| with `&rest`        | `at-least-one: arity mismatch: expected at least 1, got 0` |

A parameter list that is not a list of distinct symbols, that misplaces `&rest`
(it must be followed by exactly one symbol, at the end), or a `lambda` without a
body is `error: malformed lambda`. The same problems in the shorthand are
`error: malformed define`.

## `apply`

| Name    | Arguments              | Value                                                                     |
| ------- | ---------------------- | ------------------------------------------------------------------------- |
| `apply` | a procedure and a list | the result of calling the procedure with the list's elements as arguments |

```lisp
(apply + '(1 2 3))
```

```text
6
```

`(apply + 1)` fails with `error: apply: expected list, got 1`, and a first
argument that is not a procedure fails with
`apply: expected procedure, got <value>`.

## How to approach it

- Add a compound-procedure type with parameters, rest parameter, body,
  environment, and an optional name. Your printer and your call path must handle
  it next to builtins.
- Reuse one "bind arguments" function for arity checks and frame creation;
  stage 10 calls it again for macros.
- Parameters shadow globals only inside the call frame; the global binding is
  untouched afterwards.
- Non-tail recursion in the tests never goes beyond 100 pending calls. Python's
  default recursion limit can still be too low for an evaluator that uses
  several host frames per Lisp call; the Python starter raises it to 10,000.

## Try it locally

```sh
printf '(define (square x) (* x x))\n(square 6)\nsquare\n' | python3 main.py
printf '(define (pair a b) (list a b))\n(pair 1)\n' | python3 main.py; echo "exit=$?"
```

## When a test fails

- **`define` of a procedure printed something:** it is still void.
- **`id` printed `#<procedure>`:** `define` must name an anonymous procedure.
- **The let-bound lambda printed a name:** only `define` gives names.
- **`(f 1)` changed the global `x`:** create a new frame for every call.
- **`(all)` failed instead of returning `()`:** a rest parameter accepts zero
  extra arguments.
- **The body ran when the procedure was defined:** `lambda` only stores the
  body.

## Acceptance criteria

- [ ] Applies a lambda expression immediately.
- [ ] The define shorthand creates a named procedure.
- [ ] Define names an anonymous procedure; let does not.
- [ ] Runs a body of several expressions and returns the last.
- [ ] Calls procedures with zero and three parameters.
- [ ] Recursion computes factorials exactly.
- [ ] Passes procedures, including builtins, as arguments.
- [ ] `&rest` collects the remaining arguments in a list.
- [ ] Apply calls a procedure with a list of arguments.
- [ ] Parameters shadow globals only during the call.
- [ ] Evaluates the body only when the procedure is called.
- [ ] Reports arity errors with the procedure's name.
- [ ] Labels anonymous procedures as lambda in errors.
- [ ] Requires the fixed parameters before `&rest`.
- [ ] Rejects duplicate parameter names.
- [ ] Rejects apply without an argument list.
