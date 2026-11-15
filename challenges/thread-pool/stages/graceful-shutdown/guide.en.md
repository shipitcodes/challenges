## Graceful shutdown: drain, cancel and join

Since the first stage, the end of the script performs an implicit shutdown: it lets everything finish, joins the workers and prints the report. Now the script controls shutdown explicitly, the way a server does when it receives a termination signal: it can **drain** what is pending or **cancel** it, and in both cases it must join all of its threads without losing anything or leaving anything hanging. It is the difference between [`shutdown` and `shutdownNow`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html "Java's ExecutorService: shutdown lets queued work finish; shutdownNow tries to stop everything and returns what never started") in Java pools.

### New commands

- `shutdown`: closes the pool. It stops accepting new submissions, but the tasks already in the queue **do** run.
- `abort`: closes the pool and **cancels** every queued task at once: they never run and the report shows them as `task <id> cancelled -`. Tasks that were already running are not interrupted (a thread cannot be killed safely) and finish normally.
- `join`: the driver waits until **every** worker has exited. It requires a `shutdown` or an `abort` on some earlier line; without one, the workers would wait for work forever, so it is a validation error.

Rules that complete the contract:

- With the pool closed, `submit` does not enqueue: the task is rejected as `task <id> rejected closed`. Even if the policy is `block` and the queue is full, it does not wait.
- Repeating `shutdown` or `join` has no extra effect. `abort` after `shutdown` cancels whatever is still queued. `shutdown` after `abort` changes nothing.
- When the script ends: if the pool is not closed, an implicit `shutdown` happens; if there was no `join`, an implicit `join` happens; then the report is printed. That is exactly what your program already did.
- `wait-started`, `wait-finished` and `await` on a cancelled task return at once (`await 2 cancelled -`).
- The other commands keep working with the pool closed: `open`, `stats`, `await`. After `join`, `stats` shows `queued=0 running=0`.
- A cancelled task leaves the queue without going through `running` or `finished`: the invariant is `queued + running + finished = accepted - cancelled`. The summary's `cancelled` counter counts it.

```mermaid
---
title: Final states of a task
---
stateDiagram-v2
  [*] --> queued: submit accepted
  [*] --> rejected: queue full or pool closed
  queued --> running: a worker takes it
  queued --> cancelled: abort
  running --> finished: ok, error or panic
  finished --> [*]
  rejected --> [*]
  cancelled --> [*]
```

### Example: draining versus cancelling

```text
pool 1
submit 1 wait=a
submit 2 fib=5
submit 3 fib=6
wait-started 1
abort
open a
join
stats
```

```text
stats queued=0 running=0 finished=1
task 1 ok -
task 2 cancelled -
task 3 cancelled -
summary ok=1 error=0 panic=0 rejected=0 cancelled=2
```

Task 1 was already running when `abort` arrived, so it finishes as soon as the driver opens `a`. Tasks 2 and 3 were queued and are cancelled. With `shutdown` instead of `abort`, both would run (`task 2 ok 5`, `task 3 ok 8`) and `stats` would show `finished=3`. Note that `open a` comes **after** `abort`: if it came before, the worker might manage to take task 2 and the result would depend on the scheduler.

### When a worker may exit

A worker leaves its loop when the pool is closed and nothing is left in the queue. While the pool is open, an empty queue only means "wait". In this stage no task can create other tasks, so that condition is enough; in stage 8 you will see a case where an idle worker must not exit either while another task is still running.

### How to implement it

- Keep `closed` and `aborted` in the state guarded by the pool mutex.
- `shutdown`: set `closed` and `notify_all`, so idle workers check whether they must exit.
- `abort`: while holding the lock, empty the queue marking each task as cancelled, adjust `queued` and notify everyone, including the driver if it waits for one of those tasks.
- `join`: [wait for each thread](ref:join "Blocks until the given thread finishes") exactly once. In C++, calling `join` on an already joined `std::thread` throws `std::system_error`; in Go, `sync.WaitGroup` waits for all of them.
- In `submit`, check `closed` before capacity: a closed pool rejects without blocking.

### Errors

In addition to the earlier ones, with `error: line N:`: `join` without a `shutdown` or `abort` on an earlier line, and `shutdown`, `abort` or `join` with arguments.

### Try it locally

```sh
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 fib=5\nsubmit 3 fib=6\nwait-started 1\nshutdown\nopen a\njoin\nstats\n' | ./.shipcode/app
printf 'pool 1\nsubmit 1 wait=a\nsubmit 2 fib=5\nsubmit 3 fib=6\nwait-started 1\nabort\nopen a\njoin\nstats\n' | ./.shipcode/app
```

Compare both outputs: same input, one different line, and tasks 2 and 3 change from `ok` to `cancelled`.

### If a test fails

- **`abort-cancels-queued-tasks` reports tasks 2 and 3 as `ok`**: `abort` does not empty the queue.
- **`submit-after-shutdown-is-rejected` runs task 2**: `submit` does not check whether the pool is closed.
- **`join-waits-for-running-tasks` shows `running=1`**: `join` returned before the worker exited.
- **`closed-pool-does-not-block-submit` times out**: with `block` and a full queue, the submission waits even though the pool is closed; the driver never reaches `open a`.
- **`end-of-script-joins-after-abort` times out**: some idle worker does not wake up when the pool closes, or the end of the script does not perform the implicit `join` after an `abort`.
- **The program aborts with `std::system_error` (C++)**: you join the same thread twice.

### Acceptance criteria

- `shutdown-drains-the-queue`: `shutdown` lets queued tasks finish.
- `abort-cancels-queued-tasks`: `abort` cancels what is queued and lets running work finish.
- `submit-after-shutdown-is-rejected`: a closed pool rejects new submissions with `rejected closed`.
- `join-waits-for-running-tasks`: `join` returns only after the running task ends.
- `abort-after-shutdown`: `abort` after `shutdown` cancels whatever was still queued.
- `closed-pool-does-not-block-submit`: once the pool is closed, `block` does not wait: it rejects at once.
- `await-cancelled-and-closed`: `await` reports `cancelled` and `rejected closed`.
- `end-of-script-joins-after-abort`: without an explicit `join`, the end of the script still waits for workers.
- `repeated-shutdown-and-join`: repeating `shutdown` and `join` has no extra effect.
- `error-join-without-shutdown`: rejects `join` without an earlier `shutdown` or `abort`.
- `error-abort-with-arguments`: rejects `abort` with arguments.
