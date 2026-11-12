## You can read programs; now run them

Your reader turns any program into data or into a precise syntax error. From
this stage on, input **without** a mode directive is evaluated. This is the
interpreter's real interface, and it does not change until the end of the
project:

1. Read the whole program (tokenize, then read). A syntax error is reported as
   before (empty stdout, exit code 2) and **nothing is evaluated**, not even the
   forms before it.
2. Evaluate the top-level forms in order, in the global environment.
3. After each form, print its value in written form followed by LF, unless the
   value is _void_ (see below). This is a non-interactive
   [read–eval–print loop](https://en.wikipedia.org/wiki/Read%E2%80%93eval%E2%80%93print_loop "Read a form, evaluate it, print the result, repeat"), the loop that Lisp
   made famous.
4. If evaluating a form raises a **runtime error**, stop: the remaining forms
   are not evaluated, everything already printed stays on stdout, stderr
   receives `error: <message>`, and the exit code is 1.

```lisp
1
missing
2
```

stdout is `1` and a line feed; stderr starts with
`error: unbound symbol: missing`; the exit code is 1.

### The three outcomes

| Outcome       | stdout                          | stderr                           | Exit |
| ------------- | ------------------------------- | -------------------------------- | ---- |
| success       | every printed value             | empty                            | 0    |
| runtime error | values printed before the error | `error: <message>` (first line)  | 1    |
| syntax error  | empty                           | `syntax error at L:C: <message>` | 2    |

The **first line** of stderr after a runtime error is always
`error: <message>`. In stage 11, trace lines are added after it; tests before
that stage only check the first line.

Anything else is a _process error_: your interpreter crashing, a feature that is
not implemented yet, or the host running out of stack or memory. Those are not
part of the language, and no test expects them. Tests keep programs small: at
most 64 levels of nesting, 100 pending non-tail calls, and 1,000 list elements.

## Values and how they are printed

The printer writes a value in its **written form**, the same form the dumps use:

| Value   | Written form                                                      |
| ------- | ----------------------------------------------------------------- |
| integer | canonical decimal, for example `-7`                               |
| string  | in double quotes, escaping `\\`, `\"`, `\n`, `\t`: `"say \"hi\""` |
| symbol  | its name, without quotes: `sym`                                   |
| boolean | `#t` or `#f`                                                      |
| list    | `(` elements separated by one space `)`; the empty list is `()`   |
| void    | nothing at top level; `#<void>` when it appears inside a list     |

Later stages add procedures and macros to this table. Notice that strings and
symbols print differently: `'(a "b")` prints `(a "b")`. The printer must never
print a symbol with quotes or a string without them.

_Void_ is the value of forms that are evaluated only for their effect, such as
`define`. A top-level form whose value is void prints nothing at all, not even a
line feed.

## Evaluation rules in this stage

- **Integers, strings, booleans, and the empty list** evaluate to themselves.
- **A symbol** evaluates to the value bound to it in the nearest frame that has
  it. If no frame has it: `error: unbound symbol: <name>`.
- **`(quote d)`**, written `'d`, returns the datum `d` without evaluating it.
- **`(define name expr)`** evaluates `expr`, then binds `name` in the
  **current** frame (creating or replacing the binding). Its value is void.
- **`(let ((name expr) …) body …)`** evaluates every `expr` in the current
  environment, left to right; then creates a **new frame** whose parent is the
  current environment, binds the names there, evaluates the body forms in order,
  and returns the value of the last one.

A list whose first element is one of these keywords is a **special form**,
recognized by the symbol itself, whatever it might be bound to. Calls to
procedures arrive in the next stage; no test in this stage evaluates any other
kind of list.

### Environments are chains of frames

```mermaid
---
title: Lookup walks from the innermost frame outward
---
flowchart LR
  inner["let frame: x = inner"] -->|parent| outer["let frame: x = outer"]
  outer -->|parent| global["global frame: x = global"]
```

```lisp
(define x "global")
(let ((x "outer")) (let ((x "inner")) x))
x
```

```text
"inner"
"global"
```

Because the initializers of `let` run in the enclosing environment, they cannot
see each other:

```lisp
(define x 1)
(let ((x 2) (y x)) y)
```

```text
1
```

A `define` inside a `let` body writes the let's frame, so the binding
disappears when the `let` ends:

```lisp
(let ((x 1)) (define y 2) y)
y
```

stdout is `2`; stderr starts with `error: unbound symbol: y`; exit code 1.

### Malformed special forms

Every special form checks its **whole shape before evaluating any part of it**.
A bad shape is a runtime error with the message `malformed <keyword>`:

| Form     | Required shape                                                                  |
| -------- | ------------------------------------------------------------------------------- |
| `quote`  | exactly one operand                                                             |
| `define` | `(define symbol expr)`, exactly                                                 |
| `let`    | a list of `(symbol expr)` pairs with distinct names, and at least one body form |

So `(define x)` fails with `error: malformed define`, and `(let ((x)) x)` with
`error: malformed let`. These are runtime errors (exit code 1), not syntax
errors: the reader accepted the text, and only the evaluator knows what `let`
requires.

## How to approach it

- Write `evaluate(datum, environment)` that dispatches on the type of the
  datum. For a list, look at its first element to recognize a special form.
- A frame is a table of bindings plus a link to its parent. Lookup walks the
  links; `define` writes only the current table.
- Write the printer once as `write(value)` and reuse it in the dumps.
- Write each value as soon as its form finishes, or buffer and flush before
  reporting an error: either way, earlier output must reach stdout.
- Raise one error type for runtime errors; the starter already prints
  `error: <message>` and exits with 1.
- [SICP section 4.1](https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/6515/sicp.zip/full-text/book/book-Z-H-26.html "Structure and Interpretation of Computer Programs: the metacircular evaluator") describes this design (an evaluator
  over chained environments) in depth.

## Try it locally

```sh
printf '(define x 10)\nx\n(quote (a "b"))\n' | python3 main.py
printf '1\nmissing\n2\n' | python3 main.py; echo "exit=$?"
```

The first prints `10` and `(a "b")`. The second prints `1`, the error on stderr,
and `exit=1`.

## When a test fails

- **`define` printed something:** its value is void, and void prints nothing.
- **A string printed without quotes, or a symbol with them:** check how the
  printer distinguishes the two types.
- **`(let ((x 2) (y x)) y)` returned 2:** evaluate the initializers in the
  outer environment, before creating the new frame.
- **A global changed after a `let`:** `let` must create a new frame instead of
  writing into the current one.
- **Output before an error disappeared:** flush stdout before exiting.
- **A syntax error still printed some values:** read the whole program first.

## Acceptance criteria

- [ ] Atoms and the empty list evaluate to themselves.
- [ ] Quote returns data: strings in quotes, symbols bare.
- [ ] Prints strings with quotes, backslashes, newlines, and tabs escaped.
- [ ] Define binds silently; the symbol then evaluates to its value.
- [ ] A second define replaces the binding.
- [ ] Let evaluates its body with the new bindings.
- [ ] The innermost binding shadows outer ones without changing them.
- [ ] Lookup walks out through parent frames.
- [ ] Let initializers see the enclosing environment, not each other.
- [ ] Define inside let stays local to that frame.
- [ ] An unbound symbol keeps earlier output and stops the program.
- [ ] A syntax error anywhere prevents any evaluation.
- [ ] Rejects a define without a value.
- [ ] Rejects a let binding without an initializer.
- [ ] A program with only comments prints nothing.
