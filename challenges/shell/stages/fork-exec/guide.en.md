## fork and exec

You already have a reader that splits each line into words and a built-in `echo`. Now your shell does what defines a shell: it runs real programs. Every name that is not a built-in becomes a child process running that program, and the shell waits for it to finish before moving on to the next line.

### Mental model: clone, replace, wait

A shell never runs a program inside its own process: if it did, the program would replace it and the shell would vanish. It uses three system operations:

1. [fork](ref:spawn-process "Creates a child process that is almost identical to its parent") creates a child that is a copy of the shell. In the parent it returns the child's PID; in the child it returns 0.
2. In the child, [exec](ref:exec-program "Replaces the process image with another program; on success it never returns") replaces that copy with the requested program, its arguments and the environment.
3. The parent calls [wait](ref:wait-child "Blocks until a child finishes and returns its status") to sleep until the child finishes.

```mermaid
---
title: One external command, start to finish
---
sequenceDiagram
  participant S as Shell
  participant C as Child
  S->>C: fork (copy of the shell)
  C->>C: exec printf (new image)
  C-->>S: exits with exit(0)
  S->>S: wait reaps the child
  S->>S: reads the next line
```

What the child inherits is exactly what makes the rest of the project work: the working directory, descriptors 0, 1 and 2 (stdin, stdout, stderr) and the environment.

### This stage's contract

- If the first word is not a built-in, it is an external program:
  - if it contains `/` (for example `./args` or `tools/hello`), that file is run, relative to the current directory;
  - otherwise it is searched in the folders of the `PATH` variable. In this stage you may use your language's lookup (`execvp`, `Command::new("printf")`, `exec.LookPath`, `execvpeZ`); in the PATH lookup stage you will write it yourself.
- The child receives exactly the words of the line as its arguments. `argv[0]` is the name as written.
- The child inherits the shell's directory, stdin, stdout, stderr and environment.
- The shell waits for the child to finish before running the next line.
- If the program does not exist, the shell still writes `NAME: command not found` to stderr and continues with the next line.

Example (the tests create the helper program `args`, which prints each argument in brackets):

```sh
### setup
cat > args <<'EOF'
#!/bin/sh
for a in "$@"; do printf '[%s]\n' "$a"; done
EOF
chmod +x args
### script
./args one   two three
printf %s-%s first second
echo
```

```text
[one]
[two]
[three]
first-second
```

### Two classic traps

**Output order.** Your `echo` and the children write to the same stdout. If your language keeps the shell's output in a buffer (in C, `printf` with stdout connected to a file or pipe accumulates up to 4 KB), the texts come out of order. Write `echo`'s output directly or flush the buffer before creating each child. Also, a buffer that is not flushed at `fork` time is copied into the child and may be printed twice.

**A failed exec.** If `exec` fails in the child, that child is still a copy of the shell. If it returns to the main loop, you will have two shells running the rest of the script! In the child, report the error and exit at once with `_exit(127)` (in C, `_exit` rather than `exit`, so inherited buffers are not flushed).

### Tools per language

- C: `fork`, `execve` or `execv`, `waitpid` and `_exit` from `<unistd.h>` and `<sys/wait.h>`. Define `_POSIX_C_SOURCE` (the starter already does) to compile with `-std=c17`.
- Rust: `std::process::Command` (`spawn` and `Child::wait`). Rust does not expose `fork`; `Command` does it for you and returns an error when the program does not exist.
- Go: `syscall.ForkExec` and `syscall.Wait4`, or `os/exec` (`Cmd.Start` and `Cmd.Wait`). Go does not expose `fork` either.
- Zig: `std.posix.fork`, `std.posix.execveZ` (or `execvpeZ` for now) and `std.posix.waitpid`.

Only the standard library is allowed. Never hand the line to another shell (`sh -c`, `system`, `popen`).

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
echo one
printf two
echo
ls
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `output-order-is-preserved` fails: the shell's output sits in a buffer; write it immediately or flush it before each `fork`.
- `after` shows up twice: the child returns to the loop after a failed `exec`.
- `next` appears before `slow done`: you do not wait for the child before reading the next line.
- `child-does-not-read-the-script` prints script text: the child inherited the script as stdin or as an open descriptor.

### Acceptance criteria

- Runs a system program by name.
- The child receives each word as one argument.
- A name containing `/` runs that file directly.
- Children inherit the working directory.
- `echo` and child output keep their order.
- Waits for the child to finish before continuing.
- A child reading stdin does not consume the script.
- A failed `exec` does not duplicate output or commands.
