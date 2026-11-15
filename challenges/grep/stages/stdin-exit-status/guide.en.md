## Files, stdin and exit status

You already have a filter that reads stdin. Now `mygrep` takes files as
arguments, tells where each line comes from and, above all, reports problems
the way a Unix tool does: a message on stderr and exit status `2`.

### Mental model: operands

After the pattern come the **operands**: file paths. `mygrep` processes them one
by one, in the order given. Without operands, the input is stdin, as in the
previous stage. The operand `-` also means stdin. An error on one operand does
not stop the others: it is reported and processing continues.

At the end there are three possible results, and the shell can tell them apart:

| Status | Meaning                                                  |
| ------ | -------------------------------------------------------- |
| `0`    | At least one line was selected and there were no errors. |
| `1`    | No line was selected and there were no errors.           |
| `2`    | An error happened (even if lines were also selected).    |

This is [grep's contract](https://www.gnu.org/software/grep/manual/grep.html#Exit-Status "GNU grep exit statuses: 0 selected, 1 none selected, 2 error"):
a script can tell "not there" (1) from "could not search" (2).

### This stage's contract

- **Invocation:** `mygrep PATTERN [FILE]...`.
- **Without operands** stdin is read. **With operands** only they are read;
  stdin is ignored even if it has data, unless one operand is `-`.
- **Name of each input:** the path exactly as typed (`./src/a.go` stays
  `./src/a.go`). For stdin the name is `(standard input)`.
- **Prefix:** with two or more operands, each printed line starts with
  `NAME:`: `a.txt:TODO a`. With one operand (or none) there is no prefix.
- **Missing file:** write exactly `mygrep: NAME: No such file or directory` to
  stderr, continue with the remaining operands and exit `2`.
- **Directory operand:** reading a directory is an error:
  `mygrep: NAME: Is a directory` on stderr, continue, exit `2`. (Milestone 4's
  `-r` changes this only when `-r` is used.)
- **Other read errors** (for example permissions): `mygrep: NAME: ` plus a
  description; they also exit `2`. They are not tested because they depend on the
  sandbox user.
- **Usage error:** without a pattern (`mygrep` alone) there is nothing to search:
  write a message to stderr (we suggest
  `Usage: mygrep [OPTION]... PATTERN [FILE]...`), nothing to stdout, and exit `2`
  without reading anything.
- **Precedence:** at the end, `2` if any error happened; otherwise `0` if any
  line was selected; otherwise `1`.

Messages always start with `mygrep: `, no matter how your program was invoked.

### Examples

Two files, in argument order:

```sh
printf 'uno\nTODO a\n' > a.txt
printf 'TODO b\n' > b.txt
mygrep TODO b.txt a.txt
```

```text
b.txt:TODO b
a.txt:TODO a
```

An error does not prevent searching the other files, but it wins the status:

```sh
printf 'x\n' > a.txt
mygrep x falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
```

```text
a.txt:x
exit=2
mygrep: falta.txt: No such file or directory
```

The scenario saves stderr in `err.txt` and shows it at the end, so the result
does not depend on how you interleave stdout and stderr.

stdin together with files, using `-`:

```sh
printf 'x en archivo\n' > a.txt
printf 'x en stdin\n' | mygrep x a.txt -
```

```text
a.txt:x en archivo
(standard input):x en stdin
```

### Edge cases

- An empty file contributes no lines: if it is the only one, the status is `1`.
- A file without matches prints nothing, not even its name.
- Error messages go to stderr; sending them to stdout changes the scenario
  output and the test fails.
- Message texts are fixed (`No such file or directory`, `Is a directory`), not
  whatever your library says. Translate the system error
  ([errno](https://man7.org/linux/man-pages/man3/errno.3.html "System error codes: ENOENT missing file, EISDIR is a directory"))
  into those texts.

### How to implement it

1. Split the arguments: the first is the pattern; the rest are operands.
2. Turn "no operands" into a list containing `-` and walk the list. That way
   stdin and files go through the same search code.
3. Open each file ([opening a file](ref:open-file "Opens a path for reading and returns a system error on failure"))
   and search it with the previous stage's function, which now receives a reader
   and the name to show.
4. Keep two global flags: "I selected some line" and "an error happened". The
   final status is computed from them.
5. Detect the directory. In Go, `os.Open` accepts a directory and the error
   shows up when reading; in Python, `open` raises `IsADirectoryError`; in Zig,
   `openFile` may succeed, so check `stat().kind`.

Before writing a message to stderr, flush stdout's buffer: if someone merges
both streams with `2>&1`, the order then matches what happened.

### Try it locally

```sh
cat > s2.sh <<'EOF'
printf 'x\n' > a.txt
mkdir docs
mygrep x docs falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
EOF
sh harness/run.sh < s2.sh
```

Expected:

```text
a.txt:x
exit=2
mygrep: docs: Is a directory
mygrep: falta.txt: No such file or directory
```

### When a test fails

- **Your library's text shows up** (`open falta.txt: no such file...`,
  `[Errno 2] ...`): translate the error into the contract's fixed texts.
- **Status 0 although there was an error:** errors take precedence over
  matches.
- **It stops at the first failing file:** report and continue.
- **`(standard input)` appears without `-`:** with operands, stdin is not read.
- **No prefix with two files** or **a prefix with only one:** the prefix depends
  on the number of operands, not on how many files matched.

### Acceptance criteria

- `searches-one-file`: searches a file given as an argument, without a prefix.
- `prefixes-names-with-several-files`: with several files it prefixes `name:` in
  argument order.
- `file-without-matches-among-several`: a file without matches prints nothing
  and the result is 0.
- `no-match-in-any-file`: no match in any file exits 1.
- `ignores-stdin-when-files-given`: with file arguments it does not read stdin.
- `dash-reads-stdin`: `-` reads stdin, named `(standard input)`.
- `missing-file-exits-2`: missing file, exact stderr message, status 2.
- `error-wins-over-match`: keeps searching, but the error wins: status 2.
- `directory-operand-is-an-error`: a directory without `-r` is an
  `Is a directory` error.
- `paths-are-shown-as-given`: shows each path exactly as typed.
- `missing-pattern-is-usage-error`: no pattern, message on stderr, status 2.
- `empty-file`: an empty file selects nothing (status 1).
