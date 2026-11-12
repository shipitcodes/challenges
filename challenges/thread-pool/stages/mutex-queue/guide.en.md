## Protected state and consistent snapshots

You already have a shared FIFO queue, gates and N workers. Now the driver can **observe** the pool: wait until certain tasks have started and take a snapshot of its counters. For the snapshot to be exact, the queue and the counters must change together, under the same mutex.

### The states of a task

```mermaid
---
title: Lifecycle of a task
---
stateDiagram-v2
  [*] --> queued: submit
  queued --> running: a worker takes it
  running --> finished: it ends and stores its result
  finished --> [*]
```

- `queued`: accepted, waiting in the queue.
- `running`: a worker took it and it has not ended yet. This includes tasks that are sleeping or waiting on a gate.
- `finished`: it ended and its result is already stored.

### New commands

- `wait-started ID...`: the driver waits until **every** listed task has started, that is, it is `running` or `finished`. If it already started, or even finished, it returns at once. It prints nothing.
- `stats`: prints, at that moment, one line with the three counters:

```text
stats queued=<Q> running=<R> finished=<F>
```

`stats` lines are written when the command runs, in script order and before the final report. The ids in `wait-started` must belong to tasks submitted with `submit` on an **earlier** line; otherwise it is a validation error, even if the task is submitted further down.

### A complete example

```text
pool 2
submit 1 wait=a
submit 2 wait=b
submit 3 fib=5
submit 4 fib=6
wait-started 1 2
stats
open a
open b
```

```text
stats queued=2 running=2 finished=0
task 1 ok -
task 2 ok -
task 3 ok 5
task 4 ok 8
summary ok=4 error=0 panic=0 rejected=0 cancelled=0
```

When `wait-started 1 2` returns, both workers are blocked on gates `a` and `b`, and nobody but the driver can open them. Tasks 3 and 4 cannot start: the state is still, and the snapshot is the same on every run. The tests only ask for `stats` at moments like that, when nothing can move until the driver acts. A snapshot taken right after `open a` would depend on the scheduler; do not use it to compare results.

### The invariant and the critical section

In this stage `queued + running + finished = submitted tasks` always holds. For `stats` never to see an impossible state, every transition happens completely inside one critical section:

- **When taking a task**: remove it from the queue, subtract 1 from `queued`, add 1 to `running` and mark it as started, all while holding the lock once.
- **When finishing it**: store its result, subtract 1 from `running` and add 1 to `finished`, also in one critical section.

If you make either transition in two steps with the lock released in between, a snapshot can see the task in no state or in two.

What goes **inside** the lock: the queue, the counters, each task's state and reading the counters for `stats`. What **never** goes inside: running the task, sleeping, waiting on a gate. If a worker kept the pool lock while its task waits on a gate, `stats` and `submit` would wait forever (`queue-usable-while-a-task-blocks` checks it).

Common traps when releasing the [lock](ref:lock-guard "An object or statement that releases the mutex when it goes out of scope"):

- Rust: a `Mutex` guard lives until the end of the expression or block that contains it. In `while let` and `match` over `x.lock().unwrap()`, the lock is still held inside the body. Move what you need into a variable and release the guard (`drop`) before running anything.
- C++: delimit the critical section with braces `{ ... }` around the `std::lock_guard` or `std::unique_lock`.
- Go: `defer mu.Unlock()` inside a `for` body does not release on every iteration, only when the function returns. Use an explicit `Unlock()` or move the critical section into a small function.

### Waiting without condition variables (for now)

`wait-started` needs the driver to wait for a change made by another thread. In this stage it can do it the way gates do: take the lock, check the tasks' state, release it, sleep 1 ms and repeat. It works, but it burns CPU and adds latency; the next stage replaces it with condition variables.

### Errors

In addition to the earlier ones, with `error: line N:`:

- `wait-started` without ids;
- `wait-started` with an id that was not submitted on an earlier line;
- `stats` with arguments.

### Try it locally

```sh
printf 'pool 2\nsubmit 1 wait=a\nsubmit 2 wait=b\nsubmit 3 fib=5\nsubmit 4 fib=6\nwait-started 1 2\nstats\nopen a\nopen b\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 wait=b\nsubmit 3 fib=10\nwait-started 1\nstats\nopen a\nwait-started 2\nstats\nopen b\n' | ./.shipcode/app
```

The second one must print `stats queued=2 running=1 finished=0` and then `stats queued=1 running=1 finished=1`.

### If a test fails

- **`running` exceeds the number of workers**: you are starting one thread per task instead of using N fixed workers.
- **`queued` and `running` do not add up**: you count a task as started at another moment (for example when it is submitted, or after its first step), or you update the counters in different critical sections.
- **`finished` is lower than expected**: a worker takes the next task before recording the end of the previous one.
- **Timeout**: some thread keeps the lock while a task waits, or `wait-started` never sees the change because it does not read the shared state.

### Acceptance criteria

- `stats-before-any-task`: `stats` on a pool with no tasks reports all zeros.
- `stats-with-blocked-workers`: two blocked workers and two queued tasks.
- `stats-follow-one-worker`: successive snapshots while a single worker advances.
- `finished-counts-completed-tasks`: `finished` counts the tasks that already completed.
- `wait-started-on-finished-task`: waiting for a task that already finished returns at once.
- `queue-usable-while-a-task-blocks`: a blocked task does not hold the lock; you can still submit and inspect.
- `stats-with-eight-workers`: eight busy workers and four waiting tasks.
- `error-wait-started-unknown-task`: rejects `wait-started` for a task not submitted on an earlier line.
- `error-wait-started-without-ids`: rejects `wait-started` without ids.
- `error-stats-with-arguments`: rejects `stats` with arguments.
