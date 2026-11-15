You already have a command running as PID 1 in its own namespaces. Now you'll find out why that position is special and add `--init`, a minimal init like Docker's `docker run --init`: it forwards signals, reaps zombies and returns the command's exit status.

## Mental model

In a [PID namespace](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html "Its own PID tree; PID 1 follows special rules"), PID 1 plays the role of the system's init and the kernel treats it differently:

- **Signals without a handler.** PID 1 only receives the signals it installed a handler for. If `sh` is PID 1 and sends itself `SIGTERM`, the kernel drops it. The same happens from an ancestor namespace, except for `SIGKILL` and `SIGSTOP`, which are always delivered. That's why `docker stop` waits 10 seconds and ends with `SIGKILL` when PID 1 doesn't handle `SIGTERM`.
- **Orphans.** When a process dies, its children become children of PID 1. When a process ends, it stays a **zombie** until its parent collects it with [waitpid(2)](https://man7.org/linux/man-pages/man2/waitpid.2.html "Waits for a child to change state and frees its process table entry"). A PID 1 that never waits (for example `sleep`) piles up zombies.
- **End of the namespace.** When PID 1 exits, the kernel sends `SIGKILL` to every other process in the namespace.

`mycontainer` lives outside the container: it receives the signals sent by whoever started it (for example `kill` or Ctrl+C). For them to reach the container it must forward them to its PID 1, and PID 1 decides what to do with them.

```mermaid
---
title: Signal forwarding with --init
---
flowchart LR
  user[kill -TERM mycontainer] --> runtime[mycontainer on the host]
  runtime -->|forwards| init[mycontainer's init: PID 1]
  init -->|forwards| cmd[command: child of PID 1]
  orphan[orphans] -.->|adopts and reaps them| init
```

## Contract

Everything from the previous stage stays the same. New:

- **Forwarding from outside.** From before the container starts, `mycontainer` forwards every `SIGHUP`, `SIGINT`, `SIGQUIT`, `SIGTERM`, `SIGUSR1` and `SIGUSR2` it receives to the container's PID 1. Receiving them doesn't end it: it keeps waiting for PID 1.
- **Without `--init`** the command is PID 1 and the kernel rules apply: it ignores signals it doesn't handle and doesn't collect orphans unless it waits.
- **`--init`** (option without a value). PID 1 is your code: it does all the container setup, starts the command as a child (same environment, same `PATH` lookup and same 127/126 codes) and then:
  - forwards the same six signals to the command;
  - reaps any child that exits, including adopted orphans;
  - exits as soon as the command exits, with its status (or 128 + signal), without waiting for the other processes; the kernel kills them.
- With `--init` the command is not PID 1 and its parent is PID 1. Its exact PID is not part of the contract.

## Examples

PID 1 survives the signal it sends itself:

```sh
mycontainer run -- sh -c 'kill -TERM $$; echo "PID 1 survived SIGTERM"'
```

```text
PID 1 survived SIGTERM
```

The forwarding tests wait for the container to start through a FIFO, then send `SIGTERM` to `mycontainer`:

```sh
mkfifo ready
mycontainer run --init -- sh -c 'echo started; exec sleep 10' > ready &
pid=$!
read line < ready
kill -TERM "$pid"
status=0
wait "$pid" || status=$?
echo "exit=$status"
```

With `--init` it prints `exit=143`: the init forwards the signal to `sleep`, which dies, and the init exits with 128 + 15. The same scenario without `--init` and with `exec sleep 2` prints `exit=0`: `mycontainer` forwards the signal, but `sleep` is PID 1, has no handler and the kernel drops it.

A zombie visible from inside: `(sleep 1 &)` leaves an orphan that dies after one second; PID 1 is `exec sleep 3`, which never waits; an observer counts the processes in state `Z` after two seconds:

```sh
mycontainer run -- sh -c '(sleep 1 &); (sleep 2; cat /proc/[0-9]*/stat 2>/dev/null | cut -d" " -f3 | grep -c Z) & exec sleep 3'
```

It prints `1`. With `--init`, the init adopts the orphan and reaps it: it prints `0`.

Exit statuses with `--init`:

```sh
mycontainer run --init -- sh -c 'exit 3' || echo "exit=$?"
mycontainer run --init -- sh -c 'kill -TERM $$' || echo "exit=$?"
mycontainer run --init -- sh -c 'kill -KILL $$' || echo "exit=$?"
mycontainer run --init -- sh -c 'sleep 60 & exit 4' || echo "exit=$?"
```

```text
exit=3
exit=143
exit=137
exit=4
```

The last one returns immediately: the init doesn't wait for the background `sleep 60`.

## Edge cases

- With `--init`, the command does receive `kill -TERM $$` (it's no longer PID 1), so it exits with 143.
- The `--init` init must not collect the command with one specific `waitpid` and the orphans with another: a single `waitpid(-1, ...)` loop receives all of them; when the returned PID is the command's, you exit.
- A signal arriving while the init creates the command must not be lost. Install the handlers before creating the child and block those signals during creation; unblock them in the parent once you know the PID, and in the child before `execve` (the signal mask is inherited across `execve`).
- `mycontainer` also forwards when the container runs without `--init`; PID 1 ignoring the signal is correct behavior.

## How to implement it

1. In `mycontainer`, register [forwarding](ref:signal-handling "Installing handlers or receiving signals") for the six signals before creating the child and store its PID in a variable the handler can read.
2. In the child, reset the signals to their default action before preparing the container.
3. With `--init`, after the setup: block the signals, install the forwarding handlers, create the command (`fork` + `execve`), store its PID and unblock them; then enter the [waitpid(-1, ...)](ref:reap-children "Waiting for any child, not just one") loop, retrying when the call is interrupted (`EINTR`).

Per language:

- **C**: [sigaction(2)](https://man7.org/linux/man-pages/man2/sigaction.2.html "Installing a signal handler") with a handler that only calls `kill(pid, sig)` (safe inside a handler). Use `sigprocmask` around the `fork`.
- **Go**: [signal.Notify](https://pkg.go.dev/os/signal#Notify "Receiving signals on a channel") with a buffered channel, registered before starting the process; a goroutine forwards with `syscall.Kill`. For `--init`, start the command with `syscall.ForkExec` or `exec.Cmd.Start` and reap with a single [syscall.Wait4](https://pkg.go.dev/syscall#Wait4 "Waiting for any child with pid -1")(-1, ...) loop; don't mix that loop with `cmd.Wait()`, because one would steal the other's status. Remember that in Go the init runs on several threads: the command's PID won't be 2.
- **Rust**: declare `signal` or `sigaction`, `kill` and `waitpid` in your `extern "C"` block. The handler is an `extern "C" fn(c_int)` that reads the PID from a `static AtomicI32`. `Command::spawn` works for starting the command, but reap with your own `waitpid(-1, ...)` instead of `Child::wait`. If you block the signals with `sigprocmask` around `spawn`, unblock them in the child with `CommandExt::pre_exec`: `std` doesn't reset the new process's signal mask, and the command would ignore `SIGTERM`.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --init -- sh -c 'if [ $$ -eq 1 ]; then echo "command is PID 1"; else echo "command is not PID 1"; fi; echo "parent: $PPID"'
EOF
sh harness/run.sh < scenario.sh
```

It must print `command is not PID 1` and `parent: 1`.

## Debugging

- `exit=143` without `--init`: `mycontainer` doesn't handle `SIGTERM` and dies with the default action; it also leaves the container orphaned.
- `exit=0` after 10 seconds with `--init`: the init doesn't forward, forwards to the wrong PID, or the signal arrived before you installed the handler.
- `0` zombies without `--init`: you're always using an init, or your PID 1 isn't the command.
- `1` zombie with `--init`: your init only waits for the command's PID.
- `init-exits-with-command` times out: the init waits for all its children instead of exiting with the command.
- `exit=1` instead of `exit=137`: the init doesn't translate a death by signal to 128 + N.

## Acceptance criteria

- PID 1 survives a `SIGTERM` it doesn't handle.
- Without `--init`, a forwarded `SIGTERM` doesn't stop `sleep`.
- With `--init`, `SIGTERM` reaches the command and stops it.
- With `--init`, the command is a child of PID 1.
- Without `--init`, an orphan stays a zombie under a PID 1 that never waits.
- `--init` reaps the orphans it adopts.
- `--init` exits with the command's status, or 128 + signal.
- `--init` returns as soon as the command exits, even with background processes.
