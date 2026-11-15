## You can read correct programs; now reject broken ones

Your reader turns well-formed tokens into data. Real programs are often broken:
a missing `)`, one too many, a quote with nothing after it. In this stage the
reader reports those **structural errors** with a precise position, using the
same format and exit code as the lexical errors from stage 1.

The rule that makes this simple and predictable: **the interpreter reads the
whole program before doing anything with it.** If reading fails, nothing is
dumped now, and from stage 4 on, nothing is evaluated.

## Two phases, two kinds of syntax error

```mermaid
---
title: Where each syntax error is detected
---
flowchart LR
  text["source text"] --> p1["phase 1: tokenize everything"]
  p1 -->|"lexical error"| e1["syntax error, exit 2"]
  p1 --> p2["phase 2: read data from tokens"]
  p2 -->|"structural error"| e2["syntax error, exit 2"]
  p2 --> ok["dump or evaluate"]
```

1. **Tokenize the whole input.** The first lexical error (stage 1) stops
   everything.
2. **Read data from the tokens.** The first structural error stops everything.

Because the phases are sequential, a lexical error wins even when a structural
error appears earlier in the text. In `) "abc` the stray `)` comes first, but
the answer is `syntax error at 2:3: unterminated string`.

## Structural errors

All syntax errors use the same channel: **stdout empty**, one line on stderr,
exit code 2.

```text
syntax error at <line>:<column>: <message>
```

| Message                          | When                                    | Position         |
| -------------------------------- | --------------------------------------- | ---------------- |
| `unexpected closing parenthesis` | a `)` appears where a datum is expected | that `)`         |
| `unclosed parenthesis`           | input ends while a list is open         | that list's `(`  |
| `missing datum after <prefix>`   | input ends right after a prefix         | the prefix token |

`<prefix>` is the token kind: `quote`, `quasiquote`, `unquote`, or
`unquote-splicing`.

"Where a datum is expected" means at the top level, or immediately after a
prefix. Inside a list, `)` simply closes it. So `'(a ')` fails at the last `)`:
the second quote is waiting for its datum and finds `)` instead.

### At the end of input, report the innermost unfinished construct

When tokens run out, several constructs may be unfinished at once. Report the
**innermost** one: the one your recursive reader is working on when it runs out.

| Input        | Innermost unfinished construct | Error                                                       |
| ------------ | ------------------------------ | ----------------------------------------------------------- |
| `(a (b c)`   | the outer list                 | `syntax error at 2:1: unclosed parenthesis`                 |
| `(a (b`      | the list `(b`                  | `syntax error at 2:4: unclosed parenthesis`                 |
| `` `(a ,@ `` | the `,@` prefix                | `syntax error at 2:5: missing datum after unquote-splicing` |

(Every example in this guide starts with the line `;; mode: ast`, so the first
line of code is line 2.)

### Nothing is printed when any form is broken

```lisp
;; mode: ast
(a)
(b))
```

stdout is empty, even though `(a)` and `(b)` are fine; stderr is:

```text
syntax error at 3:4: unexpected closing parenthesis
```

Positions keep counting every line, including comments and blank lines.

## Several forms are not an error

A program is a sequence of top-level forms, so `(+ 1 2) 3` is two valid data.
Only parentheses and prefixes can be unbalanced.

## How to approach it

- Check for the end of tokens in exactly the places that need a datum: at the
  top of the loop that reads a list's elements, and right after a prefix. The
  top-level loop only calls your datum reader while tokens remain.
- The innermost-construct rule falls out naturally: the deepest active call is
  the first to notice that the tokens ran out. Give it the position of the `(`
  or prefix it is reading.
- Reuse one error type with line, column, and message for lexical and
  structural errors; the starter already prints it and exits with 2.
- Collect output in memory, or format it only after reading succeeded, so that
  a syntax error leaves stdout empty.

## Try it locally

```sh
printf ';; mode: ast\n(define (f x)\n  (* x x)\n' | python3 main.py; echo "exit=$?"
```

Expected: `syntax error at 2:1: unclosed parenthesis` on stderr, then `exit=2`.

## When a test fails

- **You reported 3:3 for an unclosed outer list:** you pointed at the end of
  input; point at the unmatched `(`.
- **`(a (b` reported the outer `(`:** report the innermost list still open.
- **`'(a ')` said "missing datum":** a `)` where a datum is expected is an
  unexpected closing parenthesis.
- **`` `(a ,@ `` reported the open list:** the dangling prefix is more inner
  than the list.
- **`) "abc` reported the `)`:** tokenize the whole input before reading.
- **Something was printed before the error:** read everything first.

## Acceptance criteria

- [ ] Reports an unclosed list at its opening parenthesis.
- [ ] Points at the outer list when only it stays open.
- [ ] Points at the innermost list still open.
- [ ] Rejects a lone closing parenthesis.
- [ ] Rejects an extra closing parenthesis after a form.
- [ ] Rejects a closing parenthesis right after a quote.
- [ ] Reports a quote with nothing after it.
- [ ] Reports a dangling `,@` before the open list.
- [ ] Reports a lexical error before an earlier structural one.
- [ ] Prints nothing when a later form is broken.
- [ ] Counts comment lines when reporting positions.
