## One shared queue, no races

You already have N workers running the tasks of a script and a report sorted by id. Now you pin down **how work is handed out**: there is a single shared queue, in arrival order, and every worker that becomes free immediately takes the oldest task. To check it deterministically you add **gates**: tasks that wait until another part of the script opens a way through.

### The queue race

Taking a task looks like one operation, but it is several: check whether the queue has something, read the first element and remove it. If two workers do it at the same time without protection, their steps interleave:

```mermaid
---
title: Two workers without a lock
---
sequenceDiagram
  participant A as Worker A
  participant Q as Queue [t1, t2]
  participant B as Worker B
  A->>Q: any tasks? yes
  B->>Q: any tasks? yes
  A->>Q: read the first: t1
  B->>Q: read the first: t1
  A->>Q: remove the first
  B->>Q: remove the first (t2 is lost)
```

The result: `t1` runs twice and `t2` never runs. That is a [data race](ref:data-race "Two threads access the same memory at once, at least one writes, and nothing orders those accesses"). In C++ it is undefined behavior (it can corrupt the queue or crash the program), in Go it corrupts memory as well, and in Rust the compiler does not even let you share the queue without a `Mutex`. The fix is to check, read and remove **inside the same critical section**, holding the [mutex](ref:mutex "Mutual-exclusion lock: only one thread at a time enters the section it guards").

On a single core a race can take thousands of runs to show up. That is why it is not proven with tests but avoided by construction. To hunt races locally, use your language's [race detector](ref:race-detector "A tool that instruments the program and reports unsynchronized concurrent accesses").

### Dynamic dispatch in arrival order

The rules for this stage:

- There is **one** waiting queue for the whole pool. `submit` appends the task at the end.
- A free worker always takes the **oldest** task (FIFO). No task is assigned in advance to a particular worker: not in turns, not by splitting the list into blocks.
- While a task is blocked, its worker stays busy with it; it does not take another.

### Gates

A **gate** is a named signal that starts closed and, once opened, stays open forever. Names have 1 to 32 characters from `a-z`, `0-9` and `-`.

- Step `wait=G`: the task stops until gate `G` is open. If it already is, it continues at once.
- Step `open=G`: opens `G`. Opening an open gate has no effect.
- Command `open G`: the driver opens `G` at that point in the script and continues without waiting for anything.

The `wait` and `open` steps do not change the task's value: a task `wait=a fib=7` reports `ok 13`.

### Why the tests use gates

A gate turns a dispatch mistake into a guaranteed hang. Look at this script:

```text
pool 2
submit 1 wait=a
submit 2 fib=3
submit 3 open=a
```

With a shared queue, one worker takes task 1 and waits; the other takes task 2, then task 3, opens `a`, and task 1 finishes:

```text
task 1 ok -
task 2 ok 2
task 3 ok -
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

If instead you dealt tasks in turns (tasks 1 and 3 to the first worker, task 2 to the second), task 3 would sit behind task 1, which is waiting precisely for task 3: the program never ends and the test times out. Other tests use the same idea to check that the queue is FIFO and that all N workers can be busy at once. None of them depends on how long each thread takes: the result is the same for every valid execution order.

### Edge cases and errors

- A gate opened before anyone waits for it stays open (`gate-stays-open`).
- Several tasks can wait on the same gate; a single `open` releases all of them.
- These are errors (with `error: line N:`): `wait=` or `open=` without a name, a name with characters outside `a-z0-9-` (uppercase letters, for example) and the `open` command without exactly one name.
- If a script waits on a gate nobody opens, your program keeps waiting: that is a deadlock in the script, not a validation error. The tests never do it.

### How to implement it

- Keep pending tasks in a [double-ended queue](ref:deque "A sequence with efficient insertion and removal at both ends") inside the state your mutex guards. A free worker takes the lock, removes the **first** element, releases the lock and runs the task.
- Gates are a set of opened names, also guarded by a mutex (the pool's or one of their own).
- For now you may wait on a gate with a gentle polling loop: take the lock, check whether it is open, release it, sleep 1 ms and repeat. In stage 4 you replace it with a condition variable.
- **Never** wait on a gate or sleep while holding the queue lock: the other workers could not take the task that opens it.

### Try it locally

```sh
printf 'pool 2\nsubmit 1 wait=a\nsubmit 2 fib=3\nsubmit 3 open=a\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=go\nsubmit 2 open=b\nsubmit 3 wait=b fib=21\nopen go\n' | ./.shipcode/app
```

Both should finish right away. If one hangs, stop it with Ctrl+C: it is a deadlock.

Recommended experiment: remove the queue lock and run 200 tasks on 8 workers under the race detector (`go build -race`, `-fsanitize=thread` in C++). In Rust, look at the compile error that stops you.

### If a test fails

- **Timeout (`free-worker-takes-next-task`, `no-fixed-split-of-tasks`, `relay-across-workers`)**: you assign tasks to workers in advance, or a blocked worker keeps the queue lock.
- **`oldest-task-starts-first` times out**: your queue removes the newest element (LIFO) instead of the oldest.
- **`all-workers-run-at-once` times out**: fewer than N workers are available at the same time.
- **`exactly-once-under-contention` reports repeated or missing tasks**: taking a task is not atomic.

### Acceptance criteria

- `free-worker-takes-next-task`: the free worker takes the next task; round-robin assignment deadlocks.
- `no-fixed-split-of-tasks`: no fixed blocks per worker; splitting the list in halves deadlocks.
- `oldest-task-starts-first`: the oldest queued task starts first.
- `all-workers-run-at-once`: all 4 workers run at once: three wait while the fourth opens.
- `driver-opens-gate`: the `open` command releases the waiting tasks.
- `gate-stays-open`: an open gate stays open for later waiters.
- `relay-across-workers`: a chain of gates that only dynamic dispatch completes.
- `exactly-once-under-contention`: 200 tasks on 8 workers, none lost or duplicated.
- `error-empty-gate-name`: rejects `wait=` without a name.
- `error-invalid-gate-name`: rejects gate names with uppercase letters.
- `error-open-without-gate`: rejects `open` without a gate.
