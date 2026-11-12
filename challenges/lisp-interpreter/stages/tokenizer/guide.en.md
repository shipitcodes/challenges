## Your interpreter starts here

Over this project you will build an interpreter for a small Lisp dialect. It is
one program with one interface, from the first stage to the last: it reads a
**complete Lisp program from standard input** (UTF-8 text), and writes results
to standard output. There are no arguments, files, or JSON envelopes: each test
sends a program to stdin and compares stdout, stderr, and the exit code.

The starter for your language already reads stdin, picks a mode, and centralizes
error output. Its three entry functions (tokens, ast, and evaluation) fail with
`error: implementa …` and exit code 1, so **every test fails on purpose** until
you implement them. Open the starter's README for the exact file and command;
for example, in Python:

```sh
printf ';; mode: tokens\n(list 12 "a b") ; fin\n' | python3 main.py
```

### Three modes, chosen by the first line

The first stages build the reader, before anything can be evaluated. To observe
it, the interpreter looks at the **first line** of the input (everything up to
the first line feed, or the whole input when there is none):

| First line, exactly | Mode       | Stages  |
| ------------------- | ---------- | ------- |
| `;; mode: tokens`   | tokens     | 1       |
| `;; mode: ast`      | ast        | 2 and 3 |
| anything else       | evaluation | 4 to 11 |

The directive is an ordinary comment: it is still line 1 of the source, so the
first real token of a test is usually on line 2. A first line with extra spaces
or a `\r` at the end is not a directive.

```mermaid
---
title: From source text to output
---
flowchart LR
  src["source text"] --> tok["tokenizer (stage 1)"]
  tok --> rd["reader (stages 2-3)"]
  rd --> ev["evaluator (stages 4-11)"]
  ev --> out["printed values"]
  tok -.->|tokens mode| dump1["token dump"]
  rd -.->|ast mode| dump2["tree dump"]
```

## Mental model: a scanner that never backtracks

A [tokenizer](https://en.wikipedia.org/wiki/Lexical_analysis "Splits raw text into meaningful units called tokens") walks the text once, from left to
right, and groups characters into tokens. It knows nothing about nesting: `)(`
is a perfectly valid token sequence. Checking that parentheses match is the
reader's job in stage 3.

## Token rules

| Kind               | Source                  | Notes                                                  |
| ------------------ | ----------------------- | ------------------------------------------------------ |
| `open`             | `(`                     |                                                        |
| `close`            | `)`                     |                                                        |
| `quote`            | `'`                     |                                                        |
| `quasiquote`       | `` ` ``                 | used by macros in stage 10                             |
| `unquote`          | `,`                     | when not followed by `@`                               |
| `unquote-splicing` | `,@`                    | one token when `@` immediately follows `,`             |
| `string`           | `"…"`                   | escapes `\"`, `\\`, `\n`, `\t`; raw line feeds allowed |
| `integer`          | `42`, `-7`, `+3`, `007` | see the atom rules below                               |
| `boolean`          | `#t`, `#f`              |                                                        |
| `symbol`           | `list`, `null?`, `+`    | every other atom                                       |

- **Whitespace** is space, tab, line feed (LF), and carriage return (CR). It
  separates tokens and is otherwise ignored. Any other character, including
  non-breaking spaces, can be part of an atom.
- **Comments** start with `;` and run to the end of the line. A `;` inside a
  string is just a character.
- **Atoms** are the longest run of characters that are not whitespace and not
  one of `(` `)` `'` `` ` `` `,` `"` `;`. So `abc"def"` is the symbol `abc`
  followed by the string `"def"`. Classify each atom in this order:
  1. It matches `[+-]?[0-9]+` with ASCII digits only → `integer`. Its value
     must lie within ±(2^53 − 1), that is, between −9007199254740991 and 9007199254740991.
  2. It is `#t` or `#f` → `boolean`. Any other atom starting with `#` is an
     error (`#true`, `#\a`, `#`).
  3. Anything else → `symbol`. Symbols are case-sensitive. `1.5`, `1e3`,
     `0x1F`, `1_000`, `1+`, and `-x` are symbols: this dialect has only integers.

### Positions

Every token has a position `line:column`, both starting at 1: the position of its
first character. The line increases after each LF, including the ones inside
strings and comments; the column restarts at 1. The column counts
[Unicode code points](https://www.unicode.org/glossary/#code_point "A number that identifies one character in the Unicode standard"), so `ñ`, `😀`, a tab, and a
CR each take one column.

## Output in tokens mode

Print one line per token, in order, each ending in LF:

```text
<line>:<column> <kind> <value>
```

| Kind              | Value printed                                                 |
| ----------------- | ------------------------------------------------------------- |
| punctuation kinds | the characters themselves: `(` `)` `'` `` ` `` `,` `,@`       |
| `integer`         | canonical decimal: no `+`, no leading zeros, `-0` becomes `0` |
| `string`          | written form: in quotes, with `\\`, `\"`, `\n`, `\t` escaped  |
| `symbol`          | its name                                                      |
| `boolean`         | `#t` or `#f`                                                  |

The written form of a string escapes exactly four characters (backslash, double
quote, LF, tab); everything else, including accented letters and emoji, is
printed as is. A source without tokens prints nothing. The exit code is 0.

Input:

```lisp
;; mode: tokens
(list 12 "a b") ; fin
```

Output:

```text
2:1 open (
2:2 symbol list
2:7 integer 12
2:10 string "a b"
2:15 close )
```

A string literal can span lines; its value keeps the line feed and the dump
re-escapes it:

```lisp
;; mode: tokens
"line one
line two" next
```

```text
2:1 string "line one\nline two"
3:11 symbol next
```

## Lexical errors

A lexical error stops everything: **stdout stays empty** (not even the valid
tokens before it are printed), stderr receives one line, and the exit code is 2.

```text
syntax error at <line>:<column>: <message>
```

| Message                | Position reported               | Example            |
| ---------------------- | ------------------------------- | ------------------ |
| `unterminated string`  | the opening `"`                 | `(display "oops)`  |
| `invalid escape`       | the backslash                   | `"bad \q"`         |
| `invalid literal`      | first character of the `#` atom | `(#true)`          |
| `integer out of range` | first character of the integer  | `9007199254740992` |

A backslash at the very end of the input leaves the string unterminated. When
the input has several lexical errors, report the first one in text order. For
`"\x" "unclosed` the answer is `syntax error at 2:2: invalid escape`.

These messages, and every other message in this project, are part of the
contract and are the same in every language and locale.

## How to approach it

- Read the whole input first; you need it complete for the mode check and for
  the stdout-empty-on-error rule.
- Scan by index over code points, keeping `line` and `column` up to date in one
  place (a small "advance one character" helper avoids most off-by-one bugs).
- Produce a list of token records such as `{kind, value, line, column}`, and
  only then format them. Stage 2 consumes the same list, and stage 3 needs the
  positions.
- Decide string escapes while scanning: the token's value is the decoded text.
- Classify atoms with an anchored pattern, not with your language's number
  parser: [int() / Number()](ref:number-parsing "Host number parsers accept forms this dialect treats as symbols") accept `1_000`, `0x1F`, or `1e3` in some
  languages. A [full-match regular expression](ref:regex-full-match "Checks that the whole text, not a prefix, matches the pattern") is the safest test.
- Check the integer range with exact arithmetic: [safe integers](ref:safe-integer "Integers that a 64-bit float represents exactly; JavaScript numbers are only exact up to 2^53 − 1") matter for every track.
- In JavaScript and TypeScript, strings are indexed in UTF-16 units: walk them
  with [the string iterator](ref:string-iteration "Iterates a string one Unicode code point at a time") (`for…of`, `Array.from`).

## Try it locally

```sh
printf ';; mode: tokens\n42 -7 +3 007 -0\n' | python3 main.py
printf ';; mode: tokens\n"bad \\q"\n' | python3 main.py; echo "exit=$?"
```

Replace `python3 main.py` with your starter's run command (`node src/index.js`
or `node src/index.ts`). The second command must print
`syntax error at 2:6: invalid escape` on stderr and `exit=2`.

## When a test fails

- **A column is one too high after an emoji:** you are counting UTF-16 units.
- **`1_000` or `0x1F` came out as `integer`:** the host parser accepted it;
  classify with the pattern first.
- **`+3` printed as `+3` or `007` as `007`:** print the integer's value, not
  its text.
- **Positions after a multi-line string are wrong:** update the line counter
  inside strings too.
- **Some tokens were printed before a syntax error:** tokenize everything, then
  print.
- **`, @e` became `unquote-splicing`:** only `,@` with nothing in between is a
  single token.

## Acceptance criteria

- [ ] Dumps a list with a string and drops the comment.
- [ ] Positions advance across lines, tabs, and CRLF endings.
- [ ] Comments run to the end of the line, never inside strings.
- [ ] Integers with signs and leading zeros print canonically.
- [ ] Tokens that only look numeric are symbols.
- [ ] String escapes decode and print in canonical form.
- [ ] A raw newline inside a string is kept and advances the line.
- [ ] Recognizes quote, quasiquote, unquote, and unquote-splicing.
- [ ] Parentheses, quotes, string quotes, and semicolons end an atom.
- [ ] Columns count Unicode code points, not UTF-16 units.
- [ ] Tokens mode accepts unbalanced parentheses.
- [ ] A source with only comments prints nothing.
- [ ] Reports an unterminated string at its opening quote.
- [ ] Reports an invalid escape at the backslash.
- [ ] Rejects `#` literals other than `#t` and `#f`.
- [ ] Rejects an integer beyond 2^53 − 1 and prints no tokens.
- [ ] Reports the first lexical error in text order.
