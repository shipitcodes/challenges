## You already have tokens; now build data

Your tokenizer turns text into a flat list of positioned tokens. In this stage
the **reader** turns that list into nested data: atoms and lists. In Lisp the
reader's output is at once the program's syntax tree and ordinary data that a
program can build and inspect. That property, code as data, is what makes
`quote` and macros possible later.

Tokens mode keeps working exactly as before. This stage adds the second mode:
when the first line is exactly `;; mode: ast`, the interpreter reads the whole
program and prints the tree of each top-level form.

## The data the reader produces

| Datum   | Comes from         | Keeps                                |
| ------- | ------------------ | ------------------------------------ |
| integer | an `integer` token | its value                            |
| string  | a `string` token   | the decoded text                     |
| symbol  | a `symbol` token   | its name                             |
| boolean | a `boolean` token  | true or false                        |
| list    | `(` … `)`          | its elements, in order; may be empty |

**A string and a symbol are different data even when they have the same
characters.** `"name"` is text; `name` is an identifier that the evaluator will
look up. Choose representations that can never be confused: a dedicated symbol
type is the usual answer. If symbols and strings were both plain host strings,
later stages could not tell `(display "x")` from `(display x)`.

### Prefixes are shorthand for lists

The four prefix tokens read the **one datum** that follows them and wrap it in a
two-element list:

| Source   | Reads as               |
| -------- | ---------------------- |
| `'d`     | `(quote d)`            |
| `` `d `` | `(quasiquote d)`       |
| `,d`     | `(unquote d)`          |
| `,@d`    | `(unquote-splicing d)` |

The datum can be an atom or a whole list, and prefixes nest: `''a` reads as
`(quote (quote a))`. The reader only builds the lists; their meaning comes in
stages 4 and 10.

A program is a sequence of zero or more top-level data, read in order.

```mermaid
---
title: The tree read from (+ 1 (* 2 3))
---
flowchart TD
  L1["list"] --> A["symbol +"]
  L1 --> B["integer 1"]
  L1 --> L2["list"]
  L2 --> C["symbol *"]
  L2 --> D["integer 2"]
  L2 --> E["integer 3"]
```

## Output in ast mode

Print every top-level datum as a tree, one line per node, each line ending in
LF. A node at depth `d` is indented with `2·d` spaces; top-level data have
depth 0. The node lines are:

| Node    | Line                                                  |
| ------- | ----------------------------------------------------- |
| integer | `integer <canonical decimal>`                         |
| string  | `string <written form>` (quotes and the four escapes) |
| symbol  | `symbol <name>`                                       |
| boolean | `boolean #t` or `boolean #f`                          |
| list    | `list`, followed by its elements one level deeper     |

The empty list is a `list` line with no children. Value formats are the ones
from the tokens dump. A program without data prints nothing. The exit code is 0.

```lisp
;; mode: ast
(define name "name")
'x
```

```text
list
  symbol define
  symbol name
  string "name"
list
  symbol quote
  symbol x
```

Several top-level forms, an empty list, and a nested empty list:

```lisp
;; mode: ast
x () (())
```

```text
symbol x
list
list
  list
```

In ast mode, lexical errors are reported exactly as in tokens mode: empty
stdout, `syntax error at L:C: message` on stderr, exit code 2. The tests in this
stage use well-formed parentheses; the next stage defines every structural
error.

## How to approach it

- Write a recursive function that reads one datum starting at the current token
  and advances past it. An opening parenthesis reads data until its matching
  `)`; a prefix reads exactly one more datum.
- Reuse the token list from stage 1; do not re-scan the text.
- These data types become the evaluator's values in stage 4, so define them
  carefully now. In Python, `bool` is a subclass of `int` (`True == 1`): test
  for booleans before integers, everywhere.
- Remember the line of the first token of every top-level datum. You will not
  print it until stage 11, where error traces report it.
- [Recursive descent](https://en.wikipedia.org/wiki/Recursive_descent_parser "A parser built from functions that call each other, one per grammar rule") is enough: nesting in the tests never goes beyond 64
  levels.

## Try it locally

```sh
printf ';; mode: ast\n(+ 1 (* 2 3))\n' | python3 main.py
printf ';; mode: ast\n`(a ,b ,@c)\n' | python3 main.py
```

## When a test fails

- **`string "name"` printed as `symbol name`:** your reader lost the difference
  between the two; keep the token kind.
- **`(quote x)` missing:** prefixes must produce a list, not a marker on the
  next datum.
- **`'(1 2)` became `(quote 1)` followed by a stray list:** the prefix wraps
  the whole next datum, including a list.
- **Wrong indentation:** two spaces per depth level, with no trailing spaces.
- **A tab inside a string broke the line:** print strings in written form,
  escaping `\t` and `\n`.

## Acceptance criteria

- [ ] Dumps a nested call as an indented tree.
- [ ] Tags integer, string, symbol, and boolean atoms.
- [ ] Keeps a string distinct from a symbol with the same name.
- [ ] Represents empty and nested empty lists.
- [ ] Dumps every top-level form in order.
- [ ] Indents four levels of nesting.
- [ ] Expands `'x` into `(quote x)`.
- [ ] Expands backquote, comma, and comma-at into lists.
- [ ] Expands nested quotes.
- [ ] Dumps strings in escaped form.
- [ ] Ignores comments inside a list.
- [ ] Reports lexical errors in ast mode too.
