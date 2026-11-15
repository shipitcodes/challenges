## A bounded queue: block or reject

You already have a pool that dispatches from a FIFO queue, waits with condition variables and publishes exact snapshots. But its queue has no limit: if the script submits tasks faster than the workers finish them, the queue grows without bound, uses memory and every new task waits longer. **Backpressure** sets a cap and pushes the problem back to whoever produces the work: it either waits or gets an immediate rejection. That is what the [rejection policies](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html "Java's ThreadPoolExecutor combines a bounded queue with policies for submissions when it is full") of production pools do.

### New command: `queue`

```text
queue <capacity> <block|reject>
```

- It is optional and, if present, must be the **second** command, right after `pool`. Without it the queue has no limit, as before.
- Capacity ranges from 1 to 1000 and counts the tasks **waiting** (`queued`). Tasks already running take no room: a slot frees when a worker **takes** a task, not when it finishes it.
- `block`: if the queue is full when the driver runs `submit`, the driver waits until there is room and then enqueues. Nothing is lost; the following commands run afterwards.
- `reject`: if the queue is full, the task is rejected right then. It never runs and the report shows it as `task <id> rejected full`. It counts in the summary's `rejected`.

A rejected task is neither queued, running nor finished: `stats` does not count it, and the invariant becomes `queued + running + finished = accepted tasks`. `wait-started` and `wait-finished` on a rejected task return at once, because it will never start.

### Example with `reject`

```text
pool 1
queue 1 reject
submit 1 wait=a
wait-started 1
submit 2 fib=5
submit 3 sleep=5000
stats
open a
```

```text
stats queued=1 running=1 finished=0
task 1 ok -
task 2 ok 5
task 3 rejected full
summary ok=2 error=0 panic=0 rejected=1 cancelled=0
```

The only worker is blocked on `a`, so task 2 takes the only slot and task 3 is rejected. If your pool accepted it, it would run it and sleep 5 s: the test would time out.

### Example with `block`

```text
pool 1
queue 1 block
submit 1 sleep=300
wait-started 1
submit 2 wait=a
submit 3 fib=6
stats
open a
```

```text
stats queued=1 running=1 finished=1
task 1 ok -
task 2 ok -
task 3 ok 8
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

Task 2 fills the queue, so `submit 3` waits. About 300 ms later, the worker finishes task 1 and takes task 2 (which then waits on `a`): the slot frees and task 3 gets in. When the driver reaches `stats`, task 1 has finished, task 2 is running and task 3 is waiting. Without a limit, `submit 3` would not wait and `stats` would show `queued=2 running=1 finished=0`.

### How to implement it

- In `submit`, holding the lock: if the queue is full and the policy is `reject`, record the result `rejected full` and return; if it is `block`, wait on a [condition variable](ref:condvar "Lets a thread sleep until another one tells it the state changed") ("there is room") with the predicate in a loop.
- When a worker takes a task out of the queue, it notifies whoever waits for room. It can be the pool's condition variable with `notify_all`, or a dedicated one.
- Capacity is compared against the size of the waiting queue, never against the running tasks.
- `block` can block the driver forever if every worker waits on gates only the driver would open. That is a deadlock in the script; the tests never do it.

### Errors

In addition to the earlier ones, with `error: line N:`: capacity outside 1..1000 (`queue 0 block`), a policy other than `block` or `reject`, a number of arguments other than two, and `queue` in any position other than the second command (including a second `queue`).

### Try it locally

```sh
printf 'pool 1\nqueue 1 reject\nsubmit 1 wait=a\nwait-started 1\nsubmit 2 fib=5\nsubmit 3 sleep=5000\nstats\nopen a\n' | ./.shipcode/app
time (printf 'pool 1\nqueue 1 block\nsubmit 1 sleep=300\nwait-started 1\nsubmit 2 wait=a\nsubmit 3 fib=6\nstats\nopen a\n' | ./.shipcode/app)
```

The second one should take about 300 ms: that is the time `submit 3` spends blocked.

### If a test fails

- **`reject-when-queue-full` times out**: you accepted task 3 and its `sleep=5000` ran.
- **`block-until-there-is-room` shows `queued=2`**: you ignore the capacity; with `block`, the submission must wait.
- **`capacity-counts-waiting-tasks-only` rejects task 3 or 4**: you also count running tasks.
- **`room-frees-when-task-starts` rejects task 4**: you free the slot when the task finishes, not when it starts.
- **`block-policy-loses-nothing` times out**: the worker takes tasks without notifying the driver waiting for room.

### Acceptance criteria

- `reject-when-queue-full`: with `reject` and a full queue the submission is rejected and never runs.
- `block-until-there-is-room`: with `block`, the submission waits until a worker takes a task from the queue.
- `capacity-counts-waiting-tasks-only`: capacity counts only waiting tasks, not running ones.
- `room-frees-when-task-starts`: a slot frees when a task starts, not when it finishes.
- `reject-several-in-a-row`: every submission beyond capacity is rejected.
- `block-policy-loses-nothing`: with `block`, many submissions wait their turn and none is lost.
- `no-queue-line-means-unbounded`: without a `queue` line the queue has no limit.
- `error-capacity-zero`: rejects a capacity of 0.
- `error-unknown-policy`: rejects a policy other than `block` or `reject`.
- `error-queue-not-after-pool`: rejects `queue` unless it comes right after `pool`.
