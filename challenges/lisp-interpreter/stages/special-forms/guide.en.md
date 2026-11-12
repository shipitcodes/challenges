## You can call procedures; now control what gets evaluated

A procedure call evaluates **all** of its operands before running. That is
exactly wrong for a conditional: `(if (= d 0) 0 (/ n d))` must not divide when
`d` is zero. Special forms decide which of their parts are evaluated, and when.
In this stage you add the forms that choose, sequence, and assign, plus the
first two output procedures.

## Truth: only `#f` is false

Every conditional in the language uses one rule: **`#f` is false and every
other value is true**, including `0`, `()`, and `""`. This differs from Python
and JavaScript, where `0` and `""` are falsy; do not let the host's rule leak
into the interpreter.

```lisp
(if 0 'true 'false)
(if '() 'true 'false)
(not 0)
```

```text
true
true
#f
```

## New special forms

| Form                     | Evaluation                                                                  | Value                                                    |
| ------------------------ | --------------------------------------------------------------------------- | -------------------------------------------------------- |
| `(if test then else)`    | evaluates `test`, then **only one** of `then` / `else`                      | the chosen branch's value                                |
| `(cond (test expr …) …)` | tries clauses in order; the first whose `test` is true runs its expressions | the last expression of that clause; void if none matches |
| `(begin expr …)`         | evaluates the expressions in order                                          | the last one                                             |
| `(and expr …)`           | left to right, stops at the first `#f`                                      | `#f`, or the last value; `(and)` is `#t`                 |
| `(or expr …)`            | left to right, stops at the first true value                                | that value, or `#f`; `(or)` is `#f`                      |
| `(set! name expr)`       | evaluates `expr`, then updates the **nearest existing** binding of `name`   | void                                                     |

- `if` requires both branches: `(if c x)` is malformed. Use `cond` when only one
  branch matters.
- A `cond` clause is a list with a test and at least one expression. The test of
  the last clause may be the symbol `else`, which always matches. `else` in any
  other clause is malformed.
- `begin` needs at least one expression and does **not** create a frame.
- `set!` never creates a binding: an unbound name is
  `error: unbound symbol: <name>`.

As in stage 4, every special form checks its whole shape before evaluating
anything, and a bad shape is `error: malformed <keyword>`
(`malformed if`, `malformed cond`, `malformed begin`, `malformed set!`).

```lisp
(cond ((display "evaluated?") 1) oops)
```

stdout stays empty and stderr starts with `error: malformed cond`: the second
clause is invalid, so the first test never runs.

## New builtins

| Name      | Arguments | Effect and value                                           |
| --------- | --------- | ---------------------------------------------------------- |
| `not`     | 1 value   | `#t` if the value is `#f`, otherwise `#f`                  |
| `equal?`  | 2 values  | `#t` if they have the same type and contents (see below)   |
| `display` | 1 value   | writes the value in **display form** to stdout; value void |
| `newline` | none      | writes a line feed to stdout; value void                   |

`equal?` compares integers, strings, symbols, and booleans by value, lists
element by element, and procedures by identity. A string is never equal to a
symbol.

### Display form versus written form

`display` writes like the printer, except that strings, at any depth, appear as
their raw text: no quotes, no escapes. It adds no line feed. Top-level results
are still printed in written form, so you can see both side by side:

```lisp
(display "a\"b")
(newline)
"a\"b"
(display '("x" y 1))
```

```text
a"b
"a\"b"
(x y 1)
```

The output of `display` and the printed results share stdout, in the order they
happen. Values that are void (from `display`, `newline`, `define`, `set!`, or a
`cond` without a match) print nothing at top level, but they are real values:

```lisp
(list (cond (#f 1)) (define z 0))
```

```text
(#<void> #<void>)
```

## Evaluation order is part of the contract

With `display` the order becomes visible, so here it is precisely: in a call,
the **operator first, then the operands from left to right**, and only then the
check that the operator is a procedure.

```lisp
((begin (display "f") list) (begin (display "a") 1) (begin (display "b") 2))
```

```text
fab(1 2)
```

`(5 (display "evaluated"))` prints `evaluated` and then fails with
`error: not a procedure: 5`.

## How to approach it

- Each form is a branch of your evaluator that decides what to evaluate. Write
  one truthiness function, `value is not #f`, and use it everywhere. In Python
  compare with `is False`, because `0 == False`.
- `set!` walks the frames like a lookup, then writes into the frame where the
  name was found.
- `display` needs the same printer with a flag for strings.
- Keep `if`, `cond`, `and`, `or`, and `begin` structured so that their last
  expression is evaluated "in place" of the whole form. Stage 9 relies on it.

## Try it locally

```sh
printf '(define x 1)\n(let ((x 10)) (set! x 20) (display x) (newline))\nx\n' | python3 main.py
```

Expected output: `20` on the first line (from `display` plus `newline`), then
`1`.

## When a test fails

- **`(if 0 …)` took the else branch:** you used the host language's truthiness.
- **`(not 0)` returned `#t`:** same cause.
- **`(and 1 2 3)` returned `#t`:** `and` returns the last value, not a boolean.
- **`display` printed quotes:** strings appear raw in display form.
- **A top-level `display` added an empty line:** void prints nothing.
- **`set!` created a variable:** it must fail on unbound names.
- **Output appeared before `malformed cond`:** check the whole shape first.

## Acceptance criteria

- [ ] If chooses one branch.
- [ ] Only `#f` is false: `0`, `()` and `""` count as true.
- [ ] Never evaluates the branch that is not taken.
- [ ] Display writes raw text while results are printed escaped.
- [ ] Begin evaluates in order and returns the last value.
- [ ] Cond runs the first clause whose test is true.
- [ ] A cond with no match yields void, which top level does not print.
- [ ] And/or return the deciding value and stop early.
- [ ] Set! changes the nearest existing binding.
- [ ] Rejects set! of an unbound symbol.
- [ ] Equal? compares values structurally.
- [ ] Evaluates the operator, then operands left to right.
- [ ] Evaluates operands before rejecting a non-procedure.
- [ ] Rejects an if without an alternative.
- [ ] Checks a form's whole shape before evaluating it.
