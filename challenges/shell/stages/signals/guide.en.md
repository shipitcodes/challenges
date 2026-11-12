## Signals and process groups

Your shell already runs whole pipelines with redirections. But if someone presses Ctrl-C today, everything dies, shell included. A real shell works the other way around: the running job is interrupted and the shell stays, ready for the next command. In this stage you put each job in its own **process group**, make the shell survive `SIGINT`, and forward that signal to the foreground job.

### Mental model: jobs and groups

A **job** is the set of processes of one line: a single command or a whole pipeline. Each job lives in its own [process group](ref:process-group "Groups processes so signals can be sent to them together"), whose identifier (PGID) is the PID of its first process. With [kill](ref:send-signal "Sends a signal to a process, or to a whole group when the PID is negative") and a negative PID, `kill(-pgid, SIGINT)`, the signal reaches **every** process of the group at once.

```mermaid
---
title: SIGINT forwarded to the foreground job
---
sequenceDiagram
  participant X as Whoever interrupts
  participant S as Shell
  participant J as Job group
  S->>J: launches the pipeline (PGID = first PID)
  X->>S: SIGINT
  S->>J: kill(-PGID, SIGINT)
  J-->>S: the processes die from SIGINT
  S->>S: $? = 130 and moves on to the next line
```

In a real terminal it is the terminal itself that sends Ctrl-C to the foreground group. The tests have no terminal: the signal reaches the shell (for example, a child runs `kill -INT $PPID`) and the shell forwards it. Either way the outcome is the same: the job is interrupted and the shell is not.

### This stage's contract

- `$$` expands to the shell's PID in decimal ([getpid](ref:shell-pid "Returns the current process's PID")), unquoted or inside double quotes; inside single quotes it is text.
- Every job that launches processes goes into a new group: the PGID is the PID of its first process, and every process of the pipeline joins that group **before** running its program.
- The shell [catches](ref:catch-signal "Installs a function that runs when a signal arrives") `SIGINT` with a handler (it does not ignore it with `SIG_IGN`):
  - if there is a foreground job, it sends `SIGINT` to the job's whole group;
  - if there is none, it does nothing; the shell never ends because of `SIGINT`.
- A `SIGINT` that arrives **while** the job is being created must still reach it. Two valid techniques:
  - [block](ref:block-signal "Delays delivery of a signal until it is unblocked") `SIGINT` before creating the first process and unblock it once the group is complete and recorded (the pending signal is delivered at that moment);
  - have the handler set a "SIGINT pending" flag, and have the shell forward the signal as soon as it records the group if the flag is set.
- Children start with `SIGINT` at its default action and unblocked. A handler resets on its own at `exec`, but `SIG_IGN` and the blocked-signal mask **are inherited**.
- An interrupted job sets `$?` to 130 (128 + 2) and the shell continues with the next line. If it was the script's last command, the shell exits with 130.
- Forwarding goes only to the job's group, never to the shell's own group: with `kill(0, ...)` you would also signal your shell and the test harness.
- Out of scope: stopping jobs with Ctrl-Z (`SIGTSTP`), `fg` and `bg`.

Example (`sigparent` sends `SIGINT` to its parent, your shell, and then sleeps for 30 seconds):

```sh
### setup
printf '#!/bin/sh\nkill -INT $PPID\nexec sleep 30\n' > sigparent
chmod +x sigparent
### script
sh -c "kill -INT $$"
echo survived
./sigparent
echo $?
./sigparent | cat
echo $?
sh -c "test $$ = \$PPID && echo parent-matches"
```

```text
survived
130
130
parent-matches
```

If forwarding does not work, `sleep 30` keeps running and the test times out.

### How to implement it

1. Expand `$$` like `$?`, with your process's PID.
2. When launching each process of a job, put it in the group:
   - C and Zig: `setpgid(0, pgid)` in the child and `setpgid(child, pgid)` in the parent (both calls avoid a race); the first child uses `pgid = 0`, meaning "my own PID".
   - Rust: `CommandExt::process_group(0)` for the first and `process_group(pgid)` for the rest.
   - Go: `SysProcAttr{Setpgid: true, Pgid: pgid}` (with `Pgid: 0` for the first).
3. Keep the foreground job's PGID in a variable the handler can read safely (`volatile sig_atomic_t` in C, an atomic in Rust, Go and Zig) and set it to 0 when the job ends.
4. The handler only does safe operations: read that variable, set the flag and call `kill`. Do not print messages or allocate memory there.
5. In the child, before `exec`, reset `SIGINT` (and `SIGPIPE`) to `SIG_DFL` and restore the original mask if you blocked it.

Per language:

- C: `sigaction` with `SA_RESTART` (so `waitpid` and `read` resume), `sigprocmask`, `kill`, `setpgid`.
- Rust: the standard library does not handle signals; minimal `extern "C"` declarations from libc are allowed, without crates. For example:

```rust
use std::os::raw::c_int;
extern "C" {
    fn signal(signum: c_int, handler: usize) -> usize;
    fn kill(pid: i32, sig: c_int) -> c_int;
}
const SIGINT: c_int = 2; // Linux and macOS
```

In Rust, the handler is an `extern "C" fn(c_int)` that reads an `AtomicI32` holding the PGID; use the pending-flag technique with an `AtomicBool`.

- Go: `signal.Notify(ch, syscall.SIGINT)` and a goroutine that forwards with `syscall.Kill(-pgid, syscall.SIGINT)`; use the pending flag with `atomic.Bool`. Since Go catches the signal with a handler, children get it with its default action.
- Zig: `std.posix.sigaction`, `std.posix.sigprocmask`, `std.posix.kill` and `std.posix.setpgid`. Your own PID is `std.os.linux.getpid()` (Linux) or `std.c.getpid()` (macOS).

### Interactive use (not assessed)

If your shell runs in a terminal, interactive programs inside their own group need the terminal: hand it to each foreground job with [tcsetpgrp](https://man7.org/linux/man-pages/man3/tcsetpgrp.3.html "Chooses which process group gets the terminal's input and signals"), take it back when the job ends, and ignore `SIGTTOU` in the shell. Then the terminal delivers Ctrl-C straight to the job. In Go, `SysProcAttr{Foreground: true}` does that switch for you.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
sh -c "kill -INT $$"
echo survived
sh -c 'kill -INT $$; echo not-reached'
echo $?
sh -c 'kill -INT 0'
echo $?
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

You should see `survived`, `130`, `130` and `exit=0`.

### If something fails

- The shell ends with 130 in `shell-survives-sigint`: you did not catch `SIGINT`.
- `forwards-sigint-to-foreground-job` times out: you do not forward the signal, you forward it to a PID that is not the group, or the signal arrived before you recorded the job and got lost.
- `whole-pipeline-is-interrupted` times out: you only signal the last process, or the pipeline's processes ended up in different groups.
- `children-start-with-default-sigint` prints `not-reached`: children inherited `SIG_IGN` or a mask with `SIGINT` blocked.
- `job-has-its-own-process-group` ends with status 130 or everything fails: the child is in the shell's group, so `kill -INT 0` also hits the shell and the harness.

### Acceptance criteria

- `$$` is the shell's PID (the child's parent).
- `SIGINT` sent to the shell does not end it.
- The shell forwards `SIGINT` to the foreground job (130) and continues.
- `SIGINT` reaches every process of the pipeline.
- Children start with `SIGINT` at its default action.
- Each job lives in its own process group.
- If the last job is interrupted, the shell exits 130.
