## Invert, number and group flags

You already parse `-i`, `-e` and `--`. Now you add two very common flags, `-v`
(invert the selection) and `-n` (number lines), and you accept **grouped
flags**: `-ivn` means the same as `-i -v -n`.

### Mental model: selecting is one decision, printing is another

Ask two separate questions for every line:

1. **Does it match?** That depends on the pattern and on `-i`.
2. **Is it selected?** Without `-v`, it is selected if it matches. With `-v`, it
   is selected if it does **not** match.

Everything else (printing, counting, the exit status) works on the **selected**
lines. That is why `mygrep -v si` over two `si` lines selects nothing and exits
`1`.

The line number is a different thing: it counts **every** line read from that
input, starting at 1, selected or not, empty ones included. Each file starts at 1.

### This stage's contract

- **`-v`:** selects the lines that match none of the patterns.
- **`-n`:** prefixes each printed line with `NUMBER:`, without leading zeros.
  With a file prefix the order is `NAME:NUMBER:LINE`.
- **Flag groups:** an argument such as `-ivn` holds several letters; each acts
  as if written separately. Order does not matter: `-in`, `-ni` and `-i -n` are
  equivalent.
- **`-e` inside a group:** `e` takes **the rest of the group** as the pattern if
  anything is left (`-vne-x` → `-v`, `-n`, pattern `-x`), or **the next
  argument** if `e` is the last letter (`-ne -x` → `-n`, pattern `-x`).
- **Unknown letter inside a group** (`-nY`): usage error, status 2, message on
  stderr and nothing on stdout.

### Examples

```sh
printf 'x\ny\nx\n' > a.txt
printf 'y\nx\n' > b.txt
mygrep -n x a.txt b.txt
```

```text
a.txt:1:x
a.txt:3:x
b.txt:2:x
```

Invert and number at once:

```sh
printf 'Debug: a\ninfo\nDEBUG: b\nwarn\n' | mygrep -ivn debug
```

```text
2:info
4:warn
```

`-e` at the end of a group and attached inside a group:

```sh
printf 'a -x\nb\nc -x\n' > f.txt
mygrep -ne -x f.txt
mygrep -vne-x f.txt
```

```text
1:a -x
3:c -x
2:b
```

### Edge cases

- `-v ''`: the empty pattern matches everything, so nothing is selected
  (status 1).
- Empty lines are numbered and, with `-v`, may print as `2:`.
- Numbers with two or more digits are not padded: `10:`, not ` 10:`.
- A group can mix known letters (`-ie`) with `e` at the end.

### How to implement it

1. In your parser, when an argument starts with `-` (and is neither `-` nor
   `--`), walk its letters one by one from position 1.
2. If the letter is `e`, choose between "rest of the argument" and "next
   argument", and stop walking that group.
3. Compute selection as `matches != invert` (a comparison of two booleans).
4. Keep a per-input line counter that advances with every line read, before
   deciding whether it is selected.

### Try it locally

```sh
cat > s4.sh <<'EOF'
printf 'a\n\nb\n' | mygrep -vn a
printf 'x\n' | mygrep -nY x 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s4.sh
```

Expected: `2:`, `3:b` and `exit=2`.

### When a test fails

- **Numbers skip or start at 0:** the counter must advance with every line read
  (not only selected ones) and start at 1 for each file.
- **`-in` works but `-ni` does not:** you only look at the first letter of the
  group.
- **`-ne -x` searches for `e`:** when `e` is the last letter, the pattern is the
  next argument.
- **`-v` with several patterns prints lines that match one of them:** with `-v`
  only lines matching none are selected.

### Acceptance criteria

- `invert-selection`: `-v` selects the lines that do not match.
- `line-numbers`: `-n` prefixes the 1-based line number.
- `numbers-restart-per-file`: with several files, `name:number:line`, numbered
  per file.
- `combined-cluster-vn`: the group `-vn` works.
- `cluster-order-does-not-matter`: `-in`, `-ni` and `-i -n` give the same
  result.
- `three-flag-cluster`: the group `-ivn` works.
- `invert-everything-matches`: `-v` with no selected line exits 1.
- `invert-empty-pattern`: `-v ''` selects nothing.
- `invert-keeps-empty-lines`: empty lines are numbered and can be selected.
- `numbers-beyond-nine`: two-digit numbers without padding.
- `e-at-end-of-cluster`: `-e` ending a group takes the next argument or the rest
  of the group.
- `invalid-letter-in-cluster`: an unknown letter in a group is a usage error.
