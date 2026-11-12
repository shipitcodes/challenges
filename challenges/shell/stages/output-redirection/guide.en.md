## Output redirection

Your commands already write to the shell's stdout or into a pipe. Now they can write to files: `echo hi > out.txt`, `make >> log.txt`, `cc main.c 2> errors.txt`, `./build > all.txt 2>&1`. It is the same idea as the pipe (changing what a descriptor points to before running the program), but with files and with an order that matters.

### Mental model: a descriptor table

Every process has a table: number 0 is stdin, 1 is stdout and 2 is stderr. Redirecting means changing which open file an entry of that table points to, with [open](ref:open-file "Opens or creates a file and returns a descriptor") and [dup2](ref:duplicate-descriptor "Makes one descriptor refer to the same open file as another"). Redirections apply **from left to right**, so the order changes the result:

```text
./warn > all.txt 2>&1                 ./warn 2>&1 > only-out.txt
start:   1 → stdout   2 → stderr      start:   1 → stdout   2 → stderr
> all:   1 → all.txt                  2>&1:    2 → stdout (copy of 1)
2>&1:    2 → all.txt (copy of 1)      > only:  1 → only-out.txt
```

In the first case both streams go to the file; in the second, stderr stays on the original stdout.

### This stage's contract

- Operators (unquoted):
  - `> FILE`: stdout to the file; creates it if missing (mode `0666` before the umask) and truncates it if it exists.
  - `>> FILE`: stdout to the end of the file; creates it if missing.
  - `2> FILE`: stderr to the file, creating or truncating it.
  - `2>&1`: stderr becomes a copy of the **current** stdout.
- The target is the next word, with the same quoting and expansion rules as any word.
- No spaces are needed (`echo hi>a.txt`) and the redirection may appear anywhere in the command (`>b.txt echo there`, `echo x>c.txt y`). The words that are not redirections form the command as usual.
- `2>` and `2>&1` only count when the `2` starts a word: `echo x2>f.txt` is the argument `x2` with its stdout redirected.
- They apply from left to right and **after** the pipes are connected, so a redirection on a pipeline command replaces the pipe for that descriptor.
- With several for the same descriptor, every file is opened in order and the last one wins: `echo hi > a.txt > b.txt` creates both and writes to `b.txt`.
- Built-ins are redirected too: after `echo to-file > f.txt`, the shell's output goes back to normal.
- If a file cannot be opened: the message `FILE: No such file or directory` (or `Permission denied`, `Is a directory`) on stderr, that command **does not run** and its status is 1. The script continues.
- An operator without a file name (`echo oops >`) is a syntax error: a message containing `syntax error`, and the shell ends with status 2.
- Not required: `2>>`, `>&`, `&>`, other descriptor numbers or here-documents.

Example (`warn` writes `out` to stdout and `warning` to stderr):

```sh
### setup
printf '#!/bin/sh\necho out\necho warning >&2\n' > warn
chmod +x warn
### script
echo first > out.txt
echo second >> out.txt
cat out.txt
./warn > all.txt 2>&1
cat all.txt
./warn 2>&1 > only-out.txt
cat only-out.txt
```

```text
first
second
out
warning
warning
out
```

### How to implement it

1. Make your reader recognize `>`, `>>`, `2>` and `2>&1` as operators, and have the parser store an ordered list of redirections with their targets in each command.
2. In the child, after connecting the pipes and before `exec`, walk the list: open the file with the right flags (`O_WRONLY|O_CREAT|O_TRUNC` or `O_APPEND`), `dup2` it onto descriptor 1 or 2 and close the original. For `2>&1`, `dup2(1, 2)`.
3. If `open` fails in the child, report it and end with `_exit(1)`.
4. For a built-in in the shell itself: save copies of descriptors 0, 1 and 2 (`dup` or `fcntl(F_DUPFD_CLOEXEC)`), apply the redirections, run the command and restore the copies. In Go and Rust you can also hand the built-in the file it should write to.
5. For a program in Rust, `Stdio::from(file)` connects a file; `File::try_clone` gives you the copy for `2>&1`. In Go, put the files in `ProcAttr.Files` or in `Cmd.Stdout`/`Cmd.Stderr` (the same `*os.File` in both for `2>&1`).

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
echo hi > a.txt > b.txt
ls
cat b.txt
printf 'b\na\n' | sort > sorted.txt
cat sorted.txt
echo hidden > missing/out.txt
echo $?
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `creates-and-truncates` shows `first` and `second`: you open without `O_TRUNC`.
- `builtin-output-restored` shows `to-terminal` inside the file, or it vanishes: you do not restore the shell's stdout after the built-in.
- `redirection-order-matters` puts both `out` and `warning` in the file: you apply `2>&1` at the end instead of at its position.
- `digit-must-start-the-word` creates an `f.txt` holding stderr: you look for `2>` inside the word.
- `open-failure-skips-command` prints `hidden`: you run the command even though the redirection failed.

### Acceptance criteria

- `>` creates the file and truncates it before writing.
- `>>` appends to the end of the file.
- `>` redirects an external program's output.
- After `echo > file`, the shell's output goes back to normal.
- A redirection needs no spaces and may appear anywhere.
- `2>` sends stderr to a file.
- `> file 2>&1` captures both streams.
- Redirections apply from left to right.
- `2>` only counts when the `2` starts the word.
- With `> a > b` both are created and the last wins.
- Redirects the output of a pipeline's last command.
- If the file cannot be opened, the command does not run and gives 1.
- `>` without a file name is a syntax error.
- A quoted or escaped `>` is plain text.
