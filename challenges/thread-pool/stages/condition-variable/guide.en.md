## Waiting without burning CPU: condition variables

You already have a shared queue, gates, `wait-started` and `stats`, and probably several waits that poll: take the lock, check, release it, sleep and repeat. In this stage you replace **all** of those waits with condition variables and add `wait-finished`, so the driver can wait for a task to finish.

### The problem with polling

A polling wait has two costs. If it sleeps between checks, it can take a full interval to notice each change: at 10 ms per check, a chain of 200 handoffs can take seconds. If it does not sleep, it burns a whole core doing nothing useful, and on a single-core machine it steals time from exactly the thread that should produce the change.

### Mental model

A [condition variable](ref:condvar "Lets a thread sleep until another one tells it the state changed") is a waiting room tied to a mutex:

- `wait(lock)`: releases the mutex and sleeps, **as one atomic operation**. When woken, it takes the mutex again before returning.
- `notify_one` / `notify_all` (in Go, `Signal` / `Broadcast`): wake one waiting thread, or all of them.

Three non-negotiable rules:

1. **Always wait in a loop** that checks the predicate. A thread can wake up without anyone telling it to (a [spurious wakeup](https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html "POSIX allows the wait to return without a signal; that is why the predicate is checked in a loop")), or wake up after another thread already consumed what it was waiting for.
2. **Change the state while holding the same mutex**, then notify. If you change the state without the lock, the waiter may check the predicate just before the change, fall asleep just after it and miss the notification forever.
3. If threads wait on the same condition variable for different reasons, use `notify_all`: `notify_one` can wake the wrong thread and leave the one that should continue asleep.

Both sides, in pseudocode:

```text
// the waiter
lock(m)
while not predicate():
    wait(cv, m)
// here the predicate is true and the lock is held
unlock(m)

// the notifier
lock(m)
change the state
notify_all(cv)
unlock(m)
```

### Who waits and who notifies in your pool

- **A worker without a task** waits until the queue has something or the script is over. `submit` and the end of the script wake it.
- **A task in `wait=G`** waits until `G` is open. The `open=G` step and the `open G` command wake it, and they must wake **every** task waiting on that gate.
- **The driver** in `wait-started` or `wait-finished` waits for a task to change state. The worker wakes it when it takes the task and when it finishes it.

You may use a single condition variable for the whole pool with `notify_all`: it is the simplest and it is correct. Splitting them (for example one for idle workers and another for the driver) avoids useless wakeups; both options pass the tests.

### New command: `wait-finished`

- `wait-finished ID...`: the driver waits until **every** listed task has finished. If it already finished, it returns at once. It prints nothing.
- The ids follow the same rule as `wait-started`: tasks submitted on an earlier line.

Together with `stats`, it gives stable snapshots after opening a gate:

```text
pool 4
submit 1 wait=a
submit 2 wait=b
submit 3 wait=c
wait-started 1 2 3
open c
wait-finished 3
stats
open a
wait-finished 1
stats
open b
wait-finished 2
stats
```

```text
stats queued=0 running=2 finished=1
stats queued=0 running=1 finished=2
stats queued=0 running=0 finished=3
task 1 ok -
task 2 ok -
task 3 ok -
summary ok=3 error=0 panic=0 rejected=0 cancelled=0
```

If every gate shares one condition variable and a task checks its gate with an `if` instead of a loop, opening `c` also wakes tasks 1 and 2, which continue even though their gates are closed: the first snapshot could show more than one finished task.

### A timed test: the handoffs

`ping-pong-wakeups-are-prompt` makes two tasks pass the turn 200 times through gates (`wait=a1 open=b1 wait=a2 open=b2 ...` against `open=a1 wait=b1 open=a2 wait=b2 ...`). With condition variables each handoff takes microseconds. A loop that sleeps 10 ms between checks can take up to 10 ms to notice each handoff and exceed this stage's 2 s limit. Every test in this stage has that limit.

### Errors

In addition to the earlier ones, with `error: line N:`: `wait-finished` without ids, or with an id that was not submitted on an earlier line.

### Try it locally

```sh
printf 'pool 4\nsubmit 1 wait=a\nsubmit 2 wait=a\nsubmit 3 wait=a\nwait-started 1 2 3\nopen a\nwait-finished 1 2 3\nstats\n' | ./.shipcode/app
```

Also measure how much CPU an idle pool burns (not assessed, but revealing):

```sh
printf 'pool 8\nsubmit 1 sleep=2000\n' > idle.txt
time ./.shipcode/app < idle.txt
```

`real` should be around 2 s. If `user` + `sys` also approach seconds, your idle workers are spinning instead of sleeping. With condition variables, CPU time stays close to zero.

### If a test fails

- **`open-wakes-every-waiter`, `task-open-wakes-every-waiter` or `fifteen-waiters-one-gate` time out**: you use `notify_one` when opening a gate; it wakes only one of the waiting tasks.
- **`open-releases-only-its-waiters` shows too many finished tasks**: a task continues after waking without checking that its gate is open (an `if` instead of a loop).
- **`idle-workers-wake-for-new-work` times out**: a lost wakeup. `submit` adds the task without notifying, notifies before adding it or outside the lock, or the worker checks the queue without holding the lock.
- **`ping-pong-wakeups-are-prompt` times out**: some wait still polls with long pauses.
- **The snapshots do not match**: recording a task's end (result, `running`, `finished`) does not happen in one critical section before the notification.

### Acceptance criteria

- `open-wakes-every-waiter`: a single `open` wakes all three tasks waiting on the gate.
- `task-open-wakes-every-waiter`: a task that opens the gate wakes every waiting task.
- `open-releases-only-its-waiters`: opening one gate does not release waiters of another; the predicate is re-checked.
- `idle-workers-wake-for-new-work`: workers asleep on an empty queue wake up for every new submission.
- `snapshots-between-gate-openings`: `wait-finished` and `wait-started` give stable snapshots between openings.
- `fifteen-waiters-one-gate`: fifteen tasks wait on the same gate and all wake up.
- `ping-pong-wakeups-are-prompt`: 200 gate handoffs between two workers, within the 2 s limit.
- `error-wait-finished-without-ids`: rejects `wait-finished` without ids.
- `error-wait-finished-before-submit`: rejects `wait-finished` for a task submitted later.
