## A thread pool that runs a job script

A **thread pool** is a fixed set of worker threads, the **workers**, that take tasks from a queue and run them. Instead of creating one thread per task, you reuse N threads for thousands of tasks. That is how web servers, async runtimes and task frameworks work inside.

To test it reproducibly, your program is also a small interpreter: it reads a **job script** from standard input, runs it on your pool and writes a deterministic report to stdout. In this first stage the script creates the pool and submits tasks that compute and sleep. Every later stage adds commands to the same script, and everything you build here stays valid until the end.

### How your program is run

- Each test builds your project with the `build` command from `shipcode.yml` (once) and runs `run` from the project root, with the whole script on stdin. There are no arguments, environment variables or extra files.
- Your program reads **all** of stdin, validates it and, only if it is valid, creates the threads and runs the script.
- The test compares stdout byte for byte, plus the exit code: 0 when the script is valid, 1 when it is not.
- The starter already compiles and answers any input with `error: implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)`, empty stdout and exit code 1. That is why every test fails at first, on purpose.
- Every time you run `shipcode test`, the tests of the stages you already completed run again too.

### Mental model

```mermaid
---
title: From script to report
---
flowchart LR
  script[Script on stdin] --> driver[Driver: main thread]
  driver -- submit --> queue[(Task queue)]
  queue --> w1[Worker 1]
  queue --> w2[Worker 2]
  queue --> wn[Worker N]
  w1 --> res[Results by id]
  w2 --> res
  wn --> res
  res --> report[Report on stdout]
```

- The **driver** is your program's main thread: it runs the script commands one at a time, in order.
- `submit` hands a task to the pool and returns at once: the driver does not wait for the task to finish.
- The **workers** are exactly N threads created by `pool N`. Each runs one task at a time and, when it finishes, takes another.
- When the script ends, the program waits for **every** task to finish, joins each thread and only then prints the report.
- In Go, a worker is one of the N goroutines the pool starts when it is created; they are the only goroutines that run tasks (the starter README explains it).

### The script

Each line is a command. Words are separated by one or more spaces or tabs, and leading or trailing ones do not count. Blank lines and lines starting with `#` (comments) are ignored. If a line ends with `\r`, that `\r` is dropped. Lines are numbered from 1, counting blank lines and comments too.

Commands in this stage:

- `pool W`: creates the pool with `W` workers, from 1 to 64. It must be the first command and appear only once.
- `submit ID STEP...`: submits task `ID` (from 1 to 999999, never repeated) with one or more steps.

A task is a list of `name=value` **steps** the worker runs in order:

- `fib=N`, with N from 0 to 90: computes the N-th [Fibonacci](https://en.wikipedia.org/wiki/Fibonacci_sequence "fib(0) = 0, fib(1) = 1 and each term is the sum of the previous two") number (`fib(10) = 55`, `fib(90) = 2880067194370816120`, which fits in a 64-bit integer). The task's value becomes that number.
- `sleep=MS`, with MS from 0 to 10000: the worker sleeps MS milliseconds.

A task's **value** is the result of its last `fib` step; if it has none, its value is `-`. Numbers are decimal digits, with no sign and no leading zeros (`0` itself is valid).

### The report

When every task has finished, print one line per task in ascending **numeric** id order and, at the end, a summary line:

```text
task <id> <status> <detail>
summary ok=<n> error=<n> panic=<n> rejected=<n> cancelled=<n>
```

In this stage every task ends with status `ok` and its detail is its value. The summary always has the five counters, in that order. For now `error`, `panic`, `rejected` and `cancelled` are 0; later stages give them meaning (errors, panics, a full queue and cancellation). Every line uses one space between fields and ends with `\n`.

Example script:

```text
pool 2
submit 3 fib=10
submit 1 sleep=50 fib=1
submit 2 sleep=0
```

Expected output:

```text
task 1 ok 1
task 2 ok -
task 3 ok 55
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

A script with only `pool 4` prints just the `summary` line with its five counters at zero.

### Errors

Validate the whole script **before** creating any thread. If you find a problem, run nothing and write nothing to stdout: write `error: line N: <reason>` to stderr, where N is the first line with a problem, and exit with code 1. The reason is free text; the tests check the `error: line N:` prefix. If the script has no command at all (it is empty or only has comments), the message is `error: empty script`.

In this stage these are errors:

- the first command is not `pool`, or `pool` appears twice;
- a number out of range or badly written (`pool 0`, `pool 65`, `fib=91`, `sleep=2s`);
- `submit` without an id or without steps, a repeated id, a step without `=` or with a name that does not exist;
- a command that does not exist.

Later stages add new commands and steps. Until you implement them, your program treats them as unknown; no test in this stage depends on them.

### Why one test measures time

One test submits 16 tasks of 300 ms to a pool of 8 workers. In parallel they finish in about 600 ms; serially they would take 4.8 s. The time limit for this stage is 2.5 s per test: it only passes if the tasks really run at the same time.

```chart
type: bar
title: 16 tasks of 300 ms
unit: ms
Serial: 4800
Test limit: 2500
8 workers: 600
```

A `sleep` does not use CPU, so parallelism shows even if the test machine has a single core.

### How to implement it

- Split two pieces. The **interpreter** validates lines and runs commands. The **pool** owns the threads and the queue and knows nothing about the script: it receives tasks as functions or closures. The starter already has one file for each.
- First validate every line and build a list of commands; then create the pool; then run the commands in order.
- Start the N threads with [thread spawning](ref:thread-spawn "Starts a function on a new operating-system thread"). Each worker repeats: take the next task from a shared queue, run it, store its result.
- Share the queue and the results by guarding them with a [mutex](ref:mutex "Mutual-exclusion lock: only one thread at a time enters the section it guards"). Hold the lock only to take a task or store a result; **run the task with the lock released**, or your workers will run one at a time. The next stage explains why the lock is essential.
- To know when to stop: once the script is over and the queue is empty, each worker leaves its loop. The driver waits for each one with [join](ref:join "Blocks until the given thread finishes").
- `sleep` means [sleeping the current thread](ref:sleep "Suspends the current thread for at least the given time"). Compute `fib` iteratively with unsigned 64-bit integers; the recursive version is too slow for N = 90.
- Store results in a [map](ref:result-map "Key-to-value dictionary") from id to result and sort the ids as integers at the end: `10` comes after `9`.

### Try it locally

Build with the `build` command from your `shipcode.yml`, then:

```sh
printf 'pool 2\nsubmit 3 fib=10\nsubmit 1 sleep=50 fib=1\nsubmit 2 sleep=0\n' | ./.shipcode/app
echo "exit=$?"
{ printf 'pool 8\n'; i=1; while [ "$i" -le 16 ]; do printf 'submit %d sleep=300\n' "$i"; i=$((i + 1)); done; } > parallel.txt
time ./.shipcode/app < parallel.txt
printf 'pool 2\nsubmit 1 cook=3\n' | ./.shipcode/app
echo "exit=$?"
```

The second command should take about 0.6 s. The last one should print `error: line 2: ...` on stderr and `exit=1`.

### If a test fails

- **`sleeps-overlap-across-workers` times out**: your tasks run serially. Do you run the task while holding the queue lock? Do you really create N threads? Do you `join` each thread right after creating it instead of at the end? In Rust, `while let Some(t) = queue.lock().unwrap().pop_front() { ... }` keeps the lock for the whole loop body: take the task in a separate statement.
- **Ids come out as `10` before `9`**: you are sorting them as text.
- **A task is missing or appears twice**: you printed the report before every worker finished, or two workers took the same task.
- **An error test fails because there was output**: you are running or printing before validation is complete.
- **The error line number does not match**: count blank lines and comments too.

### Acceptance criteria

- `fib-results-by-id`: computes `fib` on the workers and reports by ascending id.
- `ids-sorted-numerically`: sorts ids as numbers (2, 9, 10, 100).
- `last-fib-step-is-the-value`: with several steps the value is the last `fib`'s; without `fib` it is `-`.
- `single-worker-runs-everything`: a one-worker pool runs every task.
- `sleeps-overlap-across-workers`: 16 tasks of 300 ms on 8 workers finish within the 2.5 s limit.
- `pool-without-tasks`: a script with only `pool` prints just the summary.
- `comments-blank-lines-and-spacing`: ignores comments and blank lines and accepts repeated spaces and tabs.
- `thirty-tasks-on-three-workers`: 30 tasks on 3 workers, every result exactly once.
- `error-first-command-not-pool`: error on line 1 when the first command is not `pool`.
- `error-workers-out-of-range`: rejects `pool 0` and reports its line (line 2, because line 1 is a comment).
- `error-unknown-step`: rejects an unknown step.
- `error-duplicate-task-id`: rejects a repeated id.
- `error-fib-out-of-range`: rejects `fib=91`.
- `error-unknown-command-prints-nothing`: an invalid line after valid ones: nothing runs and nothing is printed.
- `error-empty-script`: a script without commands produces `error: empty script`.
