## Your engine: dot, anchors and brackets

Until now the pattern was a fixed string. From this stage on it is a **regular
expression**, interpreted by an engine you write. Do not use the language's
engine (`regexp` in Go, `re` in Python; Zig has none): the point of the project
is to understand it from the inside, and its rules are not grep's anyway. For
example, in `[\.]` grep sees two possible characters (`\` and `.`), while Python
sees only the dot.

In this milestone you build grep's syntax in three steps: atoms and anchors now,
repetition next, and finally alternation with groups.

### Mental model: atoms and positions

A pattern becomes a sequence of **nodes**. Each node consumes one byte of the
line or checks a position:

```mermaid
---
title: The pattern ^v[0-9]\. as a sequence of nodes
---
flowchart LR
  bol["^ start of line"] --> v["byte v"]
  v --> digit["one byte from 0 to 9"]
  digit --> dot["literal byte ."]
```

To know whether a line matches, try the sequence starting at each position
`0, 1, ..., len(line)`. If from some position every node succeeds, the line
matches.

Think of each node as a function: "if I start at position `p`, at which
positions can I end?". A byte from the set ends at `p + 1` or nowhere; an anchor
ends at `p` or nowhere. A sequence chains its nodes over the positions that
survive. For now each step leaves at most one position, but write it with
**sets of positions**: in the next stage `*` produces several, and this design
keeps working without a rewrite.

Example with `c.t` on the line `a cat` (positions 0 to 5):

| Start   | `c`  | `.` | `t` | Match? |
| ------- | ---- | --- | --- | ------ |
| 0 (`a`) | none |     |     | no     |
| 2 (`c`) | {3}  | {4} | {5} | yes    |

### This stage's contract: basic syntax

| Element                              | Meaning                     |
| ------------------------------------ | --------------------------- |
| ordinary byte                        | matches itself              |
| `.`                                  | any byte (exactly one)      |
| `[abc]`, `[a-z0-9_]`                 | one byte from the set       |
| `[^0-9]`                             | one byte **not** in the set |
| `^` as the pattern's first character | start of line               |
| `$` as the pattern's last character  | end of line                 |
| `\.` `\[` `\]` `\*` `\^` `\$` `\\`   | that character, literally   |

Exact rules:

- **Bytes:** everything is compared byte by byte (`LC_ALL=C`). `.` and `[^...]`
  consume one byte, even if it is part of a UTF-8 character: `é` needs `..`.
- **Anchors:** `^` is an anchor only in the pattern's first position and `$`
  only in the last. Anywhere else they are ordinary characters: `a^b` searches
  for the text `a^b`.
- **Brackets:**
  - `]` right after `[` or `[^` is a member: `[]x]` contains `]` and `x`.
  - `a-z` is a range by byte value; if the start is greater than the end
    (`[z-a]`) it is an error.
  - `-` at the start or the end is literal: `[x-]`.
  - Inside brackets everything else is literal, the backslash included: `[\.]`
    contains `\` and `.`. A `^` that is not first is literal too.
- **Ordinary characters in basic syntax:** `+ ? | ( ) { }` match themselves (the
  next stages explain when they stop doing so under `-E`).
- **`*`** arrives in the next stage; this stage's tests do not use it.
- **`-i`:** applies to the pattern too: `[a-c]` with `-i` accepts `B`. Fold the
  set first, then negate it if it has `^`.
- **`-F`:** the pattern is a fixed string; no character is special, as in
  milestone 1. It combines with `-i` and with several `-e`.
- **Invalid patterns** (status `2`, message on stderr, nothing on stdout, no
  input read): an unclosed `[`, a `\` at the end of the pattern and a reversed
  range. We suggest `mygrep: Unmatched [`, `mygrep: Trailing backslash` and
  `mygrep: Invalid range end`.
- **Outside the contract** (not tested; you may reject them with status 2):
  named classes such as `[[:digit:]]`, `\` followed by another character (`\w`,
  `\d`; in basic syntax also `\(` or `\+`), and interval braces.

The rules follow the
[POSIX basic regular expressions](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap09.html "POSIX chapter defining basic (BRE) and extended (ERE) regular expressions"),
reduced to what `mygrep` supports.

### Examples

```sh
printf '123\n12a\n\n007\n' | mygrep -vn '[^0-9]'
```

The lines without any non-digit byte (the empty one included):

```text
1:123
3:
4:007
```

```sh
printf 'a]b\na-b\na^b\naxb\n' | mygrep 'a[]^-]b'
printf 'a\\b\na.b\naxb\n' | mygrep 'a[\.]b'
```

```text
a]b
a-b
a^b
a\b
a.b
```

```sh
printf 'caf\303\251\n' > f.txt
mygrep -c '^caf.$' f.txt || echo "exit=$?"
mygrep -c '^caf..$' f.txt
```

```text
0
exit=1
1
```

### How to implement it

1. **Parse the pattern once**, before reading input, and turn it into nodes. A
   "set" node can be a table of 256 booleans: it works for an ordinary byte, for
   `.`, for brackets and for `-i`.
2. **Errors first:** if parsing fails, exit with status 2 before opening files.
3. **Matching:** write the "end positions from `p`" function for each node kind
   and another that tries every start position. Include `len(line)` as a start:
   `^$` matches an empty line starting there.
4. **`-F`:** produce only byte nodes (or keep your milestone-1 substring search).
5. Several `-e` are several patterns parsed separately: the line matches if any
   of them matches.

For speed, a pattern without metacharacters and without `-i` may keep using the
substring search; that is optional.

### Try it locally

```sh
cat > s7.sh <<'EOF'
printf 'v1.2\nv1x2\n' | mygrep 'v1\.2'
printf 'x\n' | mygrep '[abc' 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s7.sh
```

Expected: `v1.2` and `exit=2`.

### When a test fails

- **`a[\.]b` does not accept `a\b`:** inside brackets the backslash is literal.
- **`a^b` or `x$y` find nothing:** away from the ends, `^` and `$` are ordinary
  characters.
- **`^caf.$` matches `café`:** you are comparing characters, not bytes.
- **`^$` finds no empty lines:** also try the start at position `len(line)`.
- **`[z-a]` is not an error** or **`[abc` searches anyway:** validate the whole
  pattern before reading.

### Acceptance criteria

- `dot-matches-one-byte`: `.` matches exactly one byte.
- `caret-anchors-start`: a leading `^` anchors at the start of the line.
- `dollar-anchors-end`: a trailing `$` anchors at the end of the line.
- `whole-line-and-empty-lines`: `^...$` requires the whole line and `^$` selects
  empty lines.
- `bracket-set-and-ranges`: brackets with sets and ranges.
- `negated-bracket`: `[^...]` negates the set.
- `bracket-special-members`: a leading `]`, a trailing `-` and `\` inside
  brackets are literal.
- `backslash-escapes-metacharacters`: `\` makes a metacharacter literal.
- `anchors-are-literal-in-the-middle`: `^` and `$` in the middle are literal.
- `fixed-strings-option`: `-F` treats the pattern as a fixed string.
- `ignore-case-in-brackets`: `-i` also applies to brackets.
- `bytes-not-characters`: a two-byte UTF-8 character needs two dots.
- `invalid-patterns-exit-2`: `[abc`, `abc\` and `[z-a]` exit 2.
