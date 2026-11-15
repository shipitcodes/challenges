## One pipe

Your shell already runs programs, understands quotes and has state of its own. Now you connect two processes: in `echo hello | tr a-z A-Z`, what `echo` writes is what `tr` reads. Here you learn the rule behind most shell bugs: **a reader only sees end of file when every write end is closed**.

### Mental model: two descriptors and many copies

[pipe](ref:create-pipe "Creates an in-memory channel with a read end and a write end") gives you two descriptors: one for reading and one for writing. On `fork`, every child gets a copy of **both**. With [dup2](ref:duplicate-descriptor "Makes one descriptor refer to the same open file as another") you place the right end at the number the program expects (1 for the writer, 0 for the reader) and then close every leftover copy.

```mermaid
---
title: "echo hello | tr a-z A-Z"
---
flowchart LR
  echo["echo hello<br/>fd 1 = write end"] -- bytes --> pipe[(pipe)]
  pipe -- bytes --> tr["tr a-z A-Z<br/>fd 0 = read end"]
  tr --> out[shell stdout]
```

While **one** copy of the write end stays open (in the shell, in the reader or in any other process), `tr` will wait for more data forever. And if the reader exits and nobody keeps the read end, the writer gets `SIGPIPE` when it writes (see [pipe(7)](https://man7.org/linux/man-pages/man7/pipe.7.html "Pipe semantics: end of file, SIGPIPE and capacity")); that is how `yes | head -n 2` ends.

### This stage's contract

- `A | B`: an unquoted `|` separates two commands; it needs no spaces (`echo abc|tr a-c x-z`).
- `A` and `B` run **at the same time**. `A`'s stdout goes into the pipe and `B`'s stdin comes from it. Their stderr is still the shell's.
- The shell waits for **both** before continuing, and `$?` is `B`'s status.
- A built-in inside a pipeline writes into the pipe like any other command. It may run in a child or, concurrently with the others, inside the shell (in a thread or goroutine). It must work even if it writes more than fits in the pipe (64 KB on Linux) and even if the reader exits before it does. The tests only put `echo` in pipelines; the effects of `cd`, `exit` or `export` inside a pipeline are not specified.
- If `B` does not exist: `B: command not found` and status 127. If `A` does not exist, `B` still runs and gets end of file.
- A `|` without a command on its left (`| tr a-z A-Z`) is a syntax error: a message containing `syntax error` and the shell ends with status 2. A `|` at the end of a line is not tested (real shells continue on the next line).
- A quoted or escaped `|` is text.

Example:

```sh
echo hello pipes | tr a-z A-Z
printf 'b\nc\na\n' | sort
true | false
echo $?
yes | head -n 2
```

```text
HELLO PIPES
a
b
c
1
y
y
```

### How to implement it

1. Split the list of words into commands at each unquoted `|`. This forces your reader to produce _tokens_ (words and operators), not just words.
2. Create the pipe **before** launching both children.
3. Writer child: the write end becomes its fd 1; close both originals. Reader child: the read end becomes its fd 0; close both originals.
4. In the shell, close **both** ends as soon as the children are launched; then wait for both.
5. A built-in in a pipeline: in C and Zig the simplest option is to `fork` and run it in the child. In Go and Rust, run it in a goroutine or thread that writes into the write end and closes it when done; ignore the `EPIPE`/`BrokenPipe` error.

Per-language details: in Rust, `std::io::pipe()` returns a `PipeReader` and a `PipeWriter` you can hand over with `Stdio::from`; a `Command` keeps its descriptors until it is dropped, so drop it after `spawn`. Rust ignores `SIGPIPE` in its own process (which is why you see `BrokenPipe`), but its children get the normal behavior. In Go, `os.Pipe` descriptors are close-on-exec: only those passed in `ProcAttr.Files` (or `Cmd.Stdin`/`Cmd.Stdout`) reach the child; close your copies after starting it. In C, if you run `echo` in the shell itself and the reader has already exited, `SIGPIPE` would kill your shell: use a child.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
echo hello | tr a-z A-Z
printf 'one\ntwo\n' | cat
yes | head -n 1
echo after
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

If the test hangs, it is almost always a write end left open in the shell or in the reader.

### If something fails

- `reader-sees-end-of-file` hangs: the shell (or the reader itself) keeps a copy of the write end.
- `writer-stops-when-reader-exits` hangs: the shell keeps the read end, so `yes` never gets `SIGPIPE`.
- `waits-for-both-commands` does not find `marker.txt` (`slow-touch` creates it after one second): you only wait for the last command.
- `large-builtin-output` hangs: you write the built-in `echo`'s output before launching the reader, and the pipe fills up.
- `builtin-writer-survives-closed-reader` ends the shell: `SIGPIPE` or an unhandled write error kills your shell.

### Acceptance criteria

- Connects `echo`'s output to `tr`.
- Connects two external programs.
- `|` works without surrounding spaces.
- The pipeline status is the last command's.
- The reader gets end of file (no write ends left open).
- The writer stops when the reader exits.
- Waits for both commands, not only the last.
- `echo` writes more than a pipe buffer without deadlocking.
- The shell survives when the reader closes before `echo` finishes.
- A quoted or escaped `|` is plain text.
- A `|` without a command on its left is a syntax error.
- An unknown last command gives 127.
