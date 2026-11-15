## Background jobs

Your shell already groups every job and protects itself with signals. What is missing is what turns a terminal into a place to work in parallel: `make > build.log &` starts a job and hands control back immediately. In this stage you add `&`, the `$!` variable, the `jobs` and `wait` built-ins, and the cleanup of finished children so that no **zombies** are left behind.

### Mental model: the job table

A process that ends does not disappear completely: it stays a _zombie_ until its parent collects its status with `wait`. If the shell launches jobs and never waits for them, zombies pile up. With a background job the shell cannot block waiting, so it does two things:

- it keeps each job in a **table** (number, processes, command text, state);
- before each line, it [reaps them without blocking](ref:reap-nonblocking "Asks about a finished child and returns at once if it is still running"): `waitpid(pid, &status, WNOHANG)` returns 0 if the process is still alive.

```mermaid
---
title: Life of a background job
---
stateDiagram-v2
  [*] --> Running: line ending in &
  Running --> Done: the shell reaps it before a line or in jobs
  Done --> [*]: jobs reports it once
  Running --> [*]: wait waits for it
  Done --> [*]: wait returns its status
```

### This stage's contract

- A line ending with `&` (unquoted) launches its command or pipeline as a **background** job, in its own process group, and the shell does not wait for it: it moves on to the next line at once with `$?` set to 0. An `&` anywhere else is not tested.
- `$!` expands to the PID of the last process of the most recent background job (empty if there never was one).
- Each job gets a number: 1 plus the largest number in the table, or 1 if the table is empty. Its text is the line without the final `&` and without surrounding blanks.
- Before running each line, the shell reaps, without blocking, every background process that has finished. A job whose processes have all finished becomes `Done`. So no finished child is still a zombie when the next line starts.
- `jobs` first reaps as above and then prints every job in the table by number, one line per job:

```text
[1] Running sleep 5
[2] Done ./code 3
```

`Done` jobs are removed from the table after being shown; `Running` ones stay.

- `wait` with no arguments waits for every background job, empties the table and sets `$?` to 0.
- `wait PID` waits for the job containing that process and sets `$?` to the job's status (its last process's, with 128 + N if a signal killed it); then removes it. If no job has that PID: a message on stderr and status 127.
- The `SIGINT` the shell forwards goes only to the **foreground** job: background jobs keep running.
- When the script ends, the shell does not wait for pending jobs. The tests always wait for or end their jobs.
- In interactive mode you may write `[N] PID` to stderr when launching a job; it is not assessed.

Example:

```sh
### setup
printf '#!/bin/sh\nexit "$1"\n' > code
chmod +x code
mkfifo channel
### script
cat channel &
echo through-fifo > channel
wait
./code 7 &
wait $!
echo $?
sleep 5 &
jobs
sh -c "kill $!"
wait $!
echo $?
```

```text
through-fifo
7
[1] Running sleep 5
143
```

The first part proves that `&` does not wait: `cat channel` blocks until someone writes to the FIFO, and the next line does. If your shell waited for `cat`, it would block forever.

### How to implement it

1. Recognize `&` as an operator; if it is the last token, mark the pipeline as background.
2. Launch the pipeline as usual, but instead of waiting, add an entry to the table with the PIDs, the text and a per-process state. Update `$!`.
3. At the start of each line and in `jobs`, walk the table's live processes with `waitpid(pid, WNOHANG)` (`Child::try_wait` in Rust, `syscall.Wait4(pid, &ws, syscall.WNOHANG, nil)` in Go, `std.posix.waitpid(pid, std.posix.W.NOHANG)` in Zig). Keep the status of each job's last process.
4. Reap from the main loop, always by PID. A reaper in a `SIGCHLD` handler using `waitpid(-1, ...)`, a thread or a goroutine can steal the foreground job's status or change the table at a moment the tests do not expect.
5. `wait PID` uses a blocking `waitpid` on that job's processes that are still alive.

Two tests use helpers that read `/proc/PID/stat` to tell whether a process is a zombie; they need Linux, like the environment where `shipcode test` runs.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
sleep 5 &
first=$!
sleep 6 &
jobs
sh -c "kill $first $!"
wait
jobs
printf 'b\na\n' | sort > sorted.txt &
wait
cat sorted.txt
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `background-runs-concurrently` times out: the shell waits for the job even though the line ends in `&`.
- `jobs-reports-done-once` shows `Running`: you do not reap finished processes before each line or inside `jobs`.
- `jobs-reports-done-once` shows `Done` twice: you do not remove jobs that were already reported.
- `finished-jobs-are-reaped` prints `zombie`: you only reap in `jobs` or `wait`.
- `wait-pid-returns-status` prints 0: `wait PID` does not return the job's status.
- `dollar-bang-is-last-background-pid` does not print `match`: `$!` is not the launched process's PID (the `self-pid` helper saves its own PID to `pid.txt` for the comparison).
- `background-job-ignores-forwarded-sigint` shows the job finished: you forward `SIGINT` to every job, or you put the background job in the foreground group.

### Acceptance criteria

- `&` does not wait: the next line runs meanwhile.
- Starting a background job sets `$?` to 0.
- `wait $!` returns the job's status.
- `wait` without arguments waits for every job.
- `jobs` lists running jobs with their number.
- `wait` reports 143 when the job died from `SIGTERM`.
- `jobs` reports `Done` once and then forgets the job.
- A finished job is reaped before the next command (no zombies).
- Numbering restarts at 1 when no jobs remain.
- The forwarded `SIGINT` does not reach background jobs.
- `$!` is the PID of the last background process.
- A whole pipeline can run in the background.
