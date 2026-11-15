## Options: -i, -e and --

You already search stdin and files and report errors with status 2. Now
`mygrep` starts accepting **options**. You parse them by hand, without argument
libraries: it is the best way to understand why `grep -e -v` searches for the
text `-v` and why `--` exists. This stage brings `-i`, `-e` and `--`; the next
one adds more flags and grouping.

### Mental model: options, pattern and operands

Arguments are read left to right following the
[POSIX utility conventions](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap12.html "POSIX rules for one-letter options, grouping and the -- separator"):

```text
mygrep  -i  -e rojo  -e azul  colores.txt  otro.txt
        └── options ────────┘ └──── operands ─────┘

mygrep  -i  rojo  colores.txt
        └┬┘ └┬─┘  └────┬────┘
     option pattern operand
```

- While an argument starts with `-` and is not exactly `-`, it is an option.
- `--` ends the options: what follows is the pattern or operands even if it
  starts with `-`.
- The first argument that is not an option ends the options. If there was no
  `-e`, that argument is the pattern and the rest are operands.
- Options go before the pattern. Options after it (`mygrep x f -n`) are outside
  the contract: GNU grep accepts them, other implementations treat them as
  files. The tests never do it.

### This stage's contract

- **`-i`:** ignores case **only for ASCII letters**: `A`–`Z` and `a`–`z` are
  equivalent. Every other byte must match exactly; with `LC_ALL=C`, `É` and `é`
  are different bytes. The line is printed as it was.
- **`-e PATTERN`:** the next argument is a pattern, even if it starts with `-`.
  It may also be attached: `-ePATTERN`. It can repeat: a line is selected if it
  matches **any** of the patterns.
- **With at least one `-e`,** every argument that is not an option is an
  operand (a file). With two operands there is a `name:` prefix as usual.
- **`--`:** ends the options.
- **Usage errors** (status `2`, message on stderr, nothing on stdout, no input
  read):
  - an unknown letter such as `-Y` (we suggest
    `mygrep: invalid option -- 'Y'`);
  - an unknown long option such as `--nope`;
  - `-e` as the last argument, without a pattern;
  - no pattern at all.
- The valid options so far are `-i` and `-e`. Each stage adds its own; a letter
  not implemented yet may remain an error until its stage arrives.

### Examples

```sh
printf 'Error grave\nerror leve\nERROR\nsin problemas\n' > log.txt
mygrep -i error log.txt
```

```text
Error grave
error leve
ERROR
```

A pattern that looks like an option:

```sh
printf 'usa -v para invertir\nsin opciones\n' > ayuda.txt
mygrep -e -v ayuda.txt
```

```text
usa -v para invertir
```

Several patterns:

```sh
printf 'rojo\nverde\nazul\n' > colores.txt
mygrep -e rojo -e azul colores.txt
```

```text
rojo
azul
```

ASCII-only folding (`\303\211` is `É` and `\303\251` is `é` in UTF-8):

```sh
printf '\303\211COLE\n\303\251cole\nECOLE\n' > f.txt
mygrep -i 'école' f.txt
```

```text
école
```

### How to implement it

1. Walk the arguments with an index, not a plain `for`: `-e` needs to consume
   the following argument.
2. Store the result in a structure: boolean flags, a list of patterns and a list
   of operands. The rest of the program no longer looks at `argv`.
3. For `-i`, compare byte by byte through a function that maps `A`–`Z` to
   lowercase by adding 32. Do not use Unicode-aware "lowercase" functions: they
   would change the result for `É`.
4. With several patterns, a line is selected as soon as one matches.
5. Usage errors are detected before opening any file.

### Try it locally

```sh
cat > s3.sh <<'EOF'
printf 'flag -n\nnada\n' > f.txt
mygrep -- -n f.txt
mygrep -Y x f.txt 2>err.txt || echo "exit=$?"
test -s err.txt && echo "stderr: not empty"
EOF
sh harness/run.sh < s3.sh
```

Expected: `flag -n`, `exit=2` and `stderr: not empty`.

### When a test fails

- **`-e -v` inverts instead of searching for `-v`:** the argument after `-e` is
  never parsed as an option.
- **`-e x a.txt b.txt` takes `a.txt` as the pattern:** with `-e`, the remaining
  arguments are operands.
- **`école` also selects `ÉCOLE`:** you are using a Unicode case conversion;
  restrict `-i` to ASCII.
- **The usage error prints something to stdout** or reads input: validate the
  options before searching and write only to stderr.

### Acceptance criteria

- `ignore-case-flag`: `-i` ignores letter case.
- `uppercase-pattern-with-i`: `-i` works with an uppercase pattern.
- `mixed-case-inside-word`: `-i` finds the substring inside a word.
- `ascii-only-folding`: `-i` folds only ASCII letters.
- `e-option-for-dash-pattern`: `-e` allows a pattern that starts with a dash.
- `double-dash-ends-options`: `--` ends the options.
- `repeated-e-patterns`: several `-e` select lines matching any of them.
- `e-attached-value`: `-ePATTERN` works attached.
- `e-makes-all-operands-files`: with `-e`, the remaining arguments are files.
- `ignore-case-with-e`: `-i` combines with `-e`.
- `unknown-option-is-usage-error`: `-Y` and `--nope` are usage errors (status 2).
- `e-without-argument-is-usage-error`: `-e` without a value is a usage error.
