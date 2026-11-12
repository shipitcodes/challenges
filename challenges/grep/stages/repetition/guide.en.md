## Repetition with *, + and ?

Your engine already understands bytes, `.`, brackets and anchors, and it
represents each step as a set of positions. Now you add **repetition**: `*` in
the basic syntax, and the **extended syntax** (`-E`) with `+` and `?`. This is
where sets of positions pay off: a repeated atom can end in many places at once.

### Mental model: repeating is closing a set

`b*` from position `p` can end at `p` (zero repetitions), at `p + 1` if there is
one `b`, at `p + 2` if there are two, and so on. Compute it as a **closure**:
start with `{p}`, apply the atom to every new position and add what comes out,
until the set stops growing.

```mermaid
---
title: ab*c on the line abbc
---
flowchart LR
  s0["start {0}"] -->|a| s1["{1}"]
  s1 -->|"b* (closure)"| s2["{1, 2, 3}"]
  s2 -->|c| s3["{4}: match"]
```

With a set there is no need to guess how many `b`s to take: all options are
tried at once. That also handles cases where "take as much as possible and
never give back" would fail, such as `^x=.*;$` on `x=1;y=2;`: `.*` can end
before or after the first `;`, and only one of those choices leaves a `;` at the
end.

### This stage's contract

- **`*`** (both syntaxes): zero or more repetitions of the **previous atom**: a
  byte, `.`, a bracket expression or an escaped character (`\.*`). `ab*c` is `a`,
  `b*`, `c`.
- **`-E` turns on the extended syntax.** Everything from the previous stage
  stays the same, plus:
  - `+`: one or more repetitions of the previous atom;
  - `?`: zero or one;
  - `\+` and `\?` are the literal characters `+` and `?`.
- **Without `-E`**, `+` and `?` are ordinary characters: `a+b` searches for the
  text `a+b`.
- **`-E` and `-F` together** (in any order or group, such as `-FE`) are a usage
  error: status 2 and a message on stderr. Repeating the same one (`-E -E`) is
  fine.
- **Empty matches:** a pattern that accepts the empty string (`z*`) matches any
  line.
- **Outside the contract** (not tested): stacked quantifiers (`a**`, `a+?`), a
  quantifier with nothing before it under `-E` (`*a`, `+a`) and `{n,m}` braces.
  In basic syntax, a `*` at the start of the pattern (or right after the leading
  `^`) is a literal `*`, as in grep.

### Examples

```sh
printf 'ac\nabc\nabbbc\nadc\n' | mygrep 'ab*c'
```

```text
ac
abc
abbbc
```

```sh
printf 'a+b\naab\nab?\nab\n' > f.txt
mygrep 'a+b' f.txt
mygrep 'ab?' f.txt
```

```text
a+b
ab?
```

```sh
printf 'a+b\naab\nab\nb\n' | mygrep -E 'a+b'
printf 'color\ncolour\ncolouur\n' | mygrep -E '^colou?r$'
```

```text
aab
ab
color
colour
```

### How to implement it

1. In the parser, after reading an atom, check whether `*` follows (or, under
   `-E`, `+` or `?`). If so, wrap the atom in a repetition node.
2. The end positions of `?` are `{p}` plus the atom's. Those of `*` are the
   closure described above; those of `+` are the same closure without seeding it
   with `{p}`.
3. For the closure, keep a set of "already visited" positions: that way you
   finish even if the atom can consume no bytes.
4. Pass the syntax (basic or extended) to the parser as a parameter: the same
   function decides whether `+` is an operator or a character.

### Try it locally

```sh
cat > s8.sh <<'EOF'
printf 'x=1;y=2;\nx=1\n' | mygrep '^x=.*;$'
printf 'x\n' | mygrep -FE x 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s8.sh
```

Expected: `x=1;y=2;` and `exit=2`.

### When a test fails

- **`^x=.*;$` does not match:** your `.*` takes everything and never considers
  ending earlier; use the full set of positions.
- **`ab*c` does not accept `ac`:** `*` includes zero repetitions.
- **`a+b` without `-E` finds `aab`:** in basic syntax `+` is literal.
- **The program never finishes on `z*`:** the closure must remember which
  positions it has visited.
- **`a\.*b` fails:** the atom before `*` can be an escaped character.

### Acceptance criteria

- `star-zero-or-more`: `*` repeats the previous atom zero or more times.
- `dot-star`: `.*` accepts any sequence, the empty one included.
- `star-needs-backtracking`: several repetitions require considering more than
  one split.
- `star-on-bracket-and-escape`: `*` applies to brackets and escaped characters.
- `star-can-match-empty`: a pattern that accepts the empty string selects every
  line.
- `plus-and-question-are-literal-in-basic`: without `-E`, `+` and `?` are
  ordinary.
- `extended-plus`: with `-E`, `+` repeats one or more times.
- `extended-question`: with `-E`, `?` makes the previous atom optional.
- `extended-escaped-operators`: with `-E`, `\+` and `\?` are literal.
- `extended-with-other-flags`: `-E` combines with `-i`, `-c`, `-v` and `-n`.
- `conflicting-matchers`: `-E` and `-F` together are a usage error.
