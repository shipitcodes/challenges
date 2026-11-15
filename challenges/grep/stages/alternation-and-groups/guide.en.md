## Alternation and groups

Your engine already repeats atoms with `*`, `+` and `?`. Two pieces remain to
complete the extended syntax: `|` (one alternative or another) and parentheses,
which group things so they alternate or repeat as one unit. With them, the flat
sequence of nodes becomes a **tree**.

### Mental model: an expression tree

Precedence, from highest to lowest, is: repetition, concatenation, alternation.
That is why `^ab|cd$` is two complete alternatives (`^ab` or `cd$`), and to
repeat `ab` you need a group: `(ab)+`.

```mermaid
---
title: Tree of ^(ab)+|cd$
---
flowchart TD
  alt["alternation |"] --> s1["sequence"]
  alt --> s2["sequence"]
  s1 --> bol["^"]
  s1 --> plus["+ (one or more)"]
  plus --> grp["group sequence"]
  grp --> a["a"]
  grp --> b["b"]
  s2 --> c["c"]
  s2 --> d["d"]
  s2 --> eol["$"]
```

A grammar that describes exactly that precedence:

```text
alternation := sequence ( "|" sequence )*
sequence    := ( atom quantifier* )*
atom        := byte | "." | bracket | "\" byte | "^" | "$" | "(" alternation ")"
```

With sets of positions, alternation is the **union** of each branch's end
positions, and a group behaves like an atom: its end positions are those of the
alternation inside it.

### Why sets avoid the blowup

An engine that tries paths one by one (backtracking without memory) can take
exponential time. `(a|aa)*c` over 60 `a` letters without a `c` has more than
2.5 trillion ways to split the line into `a` and `aa` pieces, and that engine
would try them all before giving up. With sets, each position enters the `*`
closure only once, so the work grows as a small polynomial of the line length.
If you prefer recursion, memoize the result of each (node, position) pair and
you get the same thing.

### This stage's contract

With `-E`:

- **`|`:** alternatives; it is the lowest-precedence operator, inside a group
  too: `gr(a|e)y`.
- **`( )`:** group. A quantifier after `)` repeats the whole group: `(ab)+`,
  `(https?://)?`, `((a|b)c)*`.
- **Anchors under `-E`:** `^` and `$` are anchors wherever they appear:
  `^ab|cd$` anchors each alternative; `(^a)` is valid too.
- **Literals under `-E`:** `\(`, `\)` and `\|`.
- **Unclosed parenthesis** (`(ab`): invalid pattern, status 2, message on
  stderr, no input read.
- **Outside the contract:** a `)` without `(` (GNU grep treats it as a literal).
  Empty alternatives or groups (`a|`, `()`) are accepted and match the empty
  string, but are not tested.
- **Several `-e`** are parsed with the same syntax; the line matches if any of
  them matches.

Without `-E`, `|`, `(` and `)` remain ordinary characters.

**Performance:** `(a|aa)*c` over a line of 60 `a` must answer within the test
time limit (8 seconds, a generous margin).

### Examples

```sh
printf 'abX\nXcd\nXabX\ncdX\n' | mygrep -E '^ab|cd$'
```

```text
abX
Xcd
```

```sh
printf 'ab\nabab\naba\n\n' | mygrep -nE '^(ab)+$'
```

```text
1:ab
2:abab
```

```sh
printf 'http://a\nhttps://b\nftp://c\nlocal\n' | mygrep -E '^(https?://)?[a-z]+$'
```

```text
http://a
https://b
local
```

### How to implement it

1. Turn your parser into a **recursive-descent** parser with one function per
   grammar rule. The function for `(` calls the alternation function again and
   then requires `)`.
2. A sequence ends at `|`, at `)` or at the end of the pattern; the alternation
   decides what to do with each.
3. Add two node kinds: alternation (a list of branches) and group (or reuse the
   sequence). The alternation's end-positions function unions its branches'.
4. Check that repeating a group that can match empty (`(a*)*`) terminates: the
   visited-positions set guarantees it.

### Try it locally

```sh
cat > s9.sh <<'EOF'
printf 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n' > a60.txt
mygrep -E '(a|aa)*c' a60.txt || echo "exit=$?"
mygrep -E '(ab' a60.txt 2>err.txt || echo "exit=$?"
EOF
time sh harness/run.sh < s9.sh
```

Expected: `exit=1` and `exit=2`, in well under a second.

### When a test fails

- **`^ab|cd$` accepts `XabX`:** the alternation ended up inside the sequence;
  `|` has the lowest precedence.
- **`(ab)+` accepts `aba`:** the `+` applied only to `b`; after `)` the group is
  repeated.
- **`no-exponential-blowup` times out:** your engine explores paths without
  memory; use sets or memoize (node, position).
- **`a|b` without `-E` selects `a`:** without `-E`, `|` is literal.
- **`f\(x\)` fails under `-E`:** escaped `(`, `)` and `|` are literal.

### Acceptance criteria

- `alternation`: `|` accepts any of the alternatives.
- `alternation-has-lowest-precedence`: `^ab|cd$` is two alternatives.
- `groups-with-quantifiers`: a group repeats as one unit.
- `alternation-inside-group`: an alternation inside a group.
- `optional-group`: an optional group with a quantifier inside.
- `nested-groups`: nested and repeated groups.
- `basic-syntax-keeps-them-literal`: without `-E`, `|` and parentheses are
  literal.
- `escaped-group-characters`: with `-E`, `\(`, `\)` and `\|` are literal.
- `unbalanced-parenthesis`: an unclosed `(` exits 2.
- `alternation-with-ignore-case-and-anchors`: anchored alternation with `-i`.
- `several-e-patterns-combine`: several `-e` with the extended syntax.
- `no-exponential-blowup`: `(a|aa)*c` over 60 letters answers fast.
