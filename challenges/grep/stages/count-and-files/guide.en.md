## Counts and file names

You already select, invert and number lines. Now you add four flags that change
**what** gets printed: `-c` counts, `-l` lists files, and `-H`/`-h` control the
name prefix.

### Mental model: one output mode per run

Line selection does not change; the report does. Exactly one mode is active,
chosen by priority:

| Priority | Mode   | What it prints for each input                     |
| -------- | ------ | ------------------------------------------------- |
| 1        | `-l`   | `NAME` once, if it has at least one selected line |
| 2        | `-c`   | `[NAME:]COUNT`, always, even when 0               |
| 3        | normal | `[NAME:][NUMBER:]LINE` for each selected line     |

In the next stage, `-q` will sit above all of them.

The `NAME:` prefix is decided **once** for the whole run:

- by default there is a prefix when there are two or more operands;
- `-H` always forces it, even with one file or with stdin;
- `-h` always removes it;
- if both appear, the last one written wins (`-hH` → with name).

### This stage's contract

- **`-c`:** prints the number of **selected** lines of each input (with `-v`,
  those that do not match). A line with several occurrences counts once. With a
  prefix: `a.txt:2`; without: `2`. `0` is printed too.
- **`-l`:** prints the name of each input with at least one selected line, once,
  in operand order. stdin is printed as `(standard input)`. `-l` uses no prefix
  and no numbers: `-h`, `-H`, `-n` and `-c` do not change its output.
- **`-H` and `-h`:** as in the table above. They affect normal lines and `-c`.
- **Exit status:** still "was any line selected?". `-c` printing only zeros exits
  `1`; so does `-l` without names.
- With `-l` you may stop reading an input as soon as you find its first selected
  line: the result can no longer change.

### Examples

```sh
printf 'ok\nok\n' > a.txt
printf 'fail\n' > b.txt
mygrep -c ok a.txt b.txt
```

```text
a.txt:2
b.txt:0
```

```sh
printf 'nada\n' > a.txt
printf 'TODO\nTODO\n' > b.txt
printf 'TODO\n' > c.txt
mygrep -l TODO a.txt b.txt c.txt
```

```text
b.txt
c.txt
```

`-H` with a single file, in the three modes:

```sh
printf 'uno\nx dos\n' > f.txt
mygrep -H x f.txt
mygrep -Hn x f.txt
mygrep -Hc x f.txt
```

```text
f.txt:x dos
f.txt:2:x dos
f.txt:1
```

### Edge cases

- `-lc` and `-cl`: `-l` wins.
- `-lv`: lists files with at least one line that does not match.
- `-c` on stdin without `-H`: just the number.
- `-hc` with several files: the counts, one per line, without names.

### How to implement it

1. Add `count`, `list` and a three-state value for the name to the parser
   result: unset, `-H` or `-h`. Each time `-H` or `-h` appears, overwrite that
   value: that is how the last one wins.
2. Compute `with_name` once from that value and the number of operands.
3. While searching each input, keep a counter of selected lines. When the input
   ends, print according to the mode.
4. Build prefixes in a single function so that `-n`, `-c` and normal output do
   not duplicate rules.

### Try it locally

```sh
cat > s5.sh <<'EOF'
printf 'x\n' > a.txt
printf 'y\n' > b.txt
mygrep -lc x a.txt b.txt
mygrep -hc x a.txt b.txt
EOF
sh harness/run.sh < s5.sh
```

Expected: `a.txt`, `1` and `0`.

### When a test fails

- **`b.txt:0` is missing:** `-c` prints every input, including zero counts.
- **`2` instead of `1` for `na na`:** you count occurrences instead of lines.
- **`-l` repeats the name:** print it once per input, not per line.
- **`-hH` without a name:** you store `-h` and `-H` as two booleans; use a single
  value that gets overwritten.
- **`-lh` prints nothing:** `-h` does not affect `-l`.

### Acceptance criteria

- `count-single-file`: `-c` prints only the number of selected lines.
- `count-several-files-includes-zero`: with several files it prints
  `name:count`, zeros included.
- `count-zero-exits-1`: `-c` prints 0 and exits 1 without matches.
- `count-lines-not-occurrences`: `-c` counts lines, not occurrences.
- `count-inverted`: `-vc` counts the lines that do not match.
- `list-files-with-matches`: `-l` prints each file with matches once.
- `list-none-exits-1`: `-l` without matches prints nothing and exits 1.
- `list-stdin-name`: `-l` on stdin prints `(standard input)`.
- `list-wins-over-count`: `-l` takes precedence over `-c`.
- `list-inverted`: `-lv` lists files with some non-matching line.
- `with-filename-single-file`: `-H` shows the name with a single file.
- `no-filename-several-files`: `-h` hides the name with several files.
- `last-of-h-and-h-wins`: between `-H` and `-h` the last one wins.
- `no-filename-does-not-hide-list`: `-h` does not change the output of `-l`.
