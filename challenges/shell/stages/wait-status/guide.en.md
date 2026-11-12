## Wait and propagate the status

Your shell already launches programs and waits for each one. But waiting is not just sleeping: `wait` returns a **status** that says how the child ended. In this stage you decode it, keep it as "the last status", expose it through `$?` and use it as the shell's exit status. It is the basis of everything a script does to know whether something worked.

### Mental model: one integer, two meanings

The status returned by `wait` is not the exit code itself. You have to [decode it](ref:decode-status "Macros and methods that tell a normal exit from a death by signal"):

- if the child **exited normally** (`exit(n)` or returning from `main`), its code is `n`, between 0 and 255;
- if a **signal** number `N` killed it (for example `SIGTERM` = 15 or `SIGKILL` = 9, see [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html "List of signals and their numbers on Linux")), the shell uses the convention

$$
\text{status} = 128 + N
$$

So a child killed by `SIGTERM` leaves status 143 and one killed by `SIGKILL`, 137.

### This stage's contract

- The shell keeps the status of the last command it ran:
  - external program: its status decoded as above;
  - `echo` (and the built-ins still to come): 0 on success;
  - command not found: 127, plus the `NAME: command not found` message.
- Blank lines and comments do not change the last status.
- `$?` expands to the last status in decimal, anywhere in a word: `echo status=$?.` prints `status=3.` if the last command exited with 3. Expansion happens while processing the line, before the command runs.
- At the end of the script the shell exits with the last status as its exit code.
- For now, a `$` followed by anything else may be treated as an ordinary character: this stage's tests only use `$?`.

Example (`code N` is a test helper that ends with `exit N`; `killself SIGNAL` sends that signal to itself):

```sh
### setup
cat > code <<'EOF'
#!/bin/sh
exit "$1"
EOF
chmod +x code
### script
false
echo $?
./code 7
echo status=$?.
./code 5
```

```text
1
status=7.
```

The shell's exit status is 5.

### How to implement it

1. Keep a `last_status` variable in the shell state, initially 0.
2. After each `wait`, decode the child's status and update `last_status`. Do the same for `echo` and for the command-not-found error.
3. While reading a word, when you find `$` followed by `?`, append the text of `last_status` to the word instead of those two characters.
4. At the end of the script, exit with `last_status`.

Per-language hints: in C use `WIFEXITED`, `WEXITSTATUS`, `WIFSIGNALED` and `WTERMSIG`. In Rust, `ExitStatus::code()` returns `None` when a signal was involved; then use `ExitStatusExt::signal()`. In Go, `syscall.WaitStatus` has `Exited`, `ExitStatus`, `Signaled` and `Signal` (with `os/exec`, take `ProcessState.Sys()`). In Zig, `std.posix.W.IFEXITED`, `EXITSTATUS`, `IFSIGNALED` and `TERMSIG`.

### Test locally

```sh
cat > /tmp/scenario.sh <<'END'
### setup
cat > killself <<'EOF'
#!/bin/sh
kill -"$1" $$
EOF
chmod +x killself
### script
false
echo $?
./killself TERM
echo $?
END
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

The `### setup` section runs under the system `sh`, so it may use quotes even though your shell does not understand them yet.

### If something fails

- You get 0 where you expected 1: you print the raw `wait` status or do not update `last_status`.
- You get 15 or 9 instead of 143 or 137: you forgot to add 128 when the child died from a signal.
- You get 0 after `./code 3` followed by a comment: lines without commands are resetting the status.
- The shell's exit status is always 0: you exit with a fixed value instead of `last_status`.

### Acceptance criteria

- `$?` is 0 after `true` and 1 after `false`.
- `$?` reports the child's exact exit code (7, 255, 0).
- `$?` expands inside a word.
- A successful `echo` sets `$?` to 0.
- An unknown command sets `$?` to 127.
- A child killed by a signal gives 128 plus the signal number.
- The shell exits with the last command's status.
- Blank lines and comments do not change the final status.
- An earlier failure does not matter if the last command succeeds.
- The shell exits 127 when the last command does not exist.
