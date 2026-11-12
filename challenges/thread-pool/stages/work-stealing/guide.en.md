## Local queues and work stealing

You already have a complete pool: a shared queue, condition variables, a bounded queue, errors and shutdown. It has two weaknesses left. Every worker competes for the same lock to take work. And tasks cannot create other tasks, which almost every recursive computation or real pipeline does. [Work stealing](https://en.wikipedia.org/wiki/Work_stealing "Each worker owns a queue and idle workers steal from other workers' queues") fixes both: each worker has its own queue, subtasks go to the queue of whoever creates them, and an idle worker steals from another worker's queue. That is how the Go scheduler, Tokio, Java's `ForkJoinPool` and Rayon work.

### What is new in the script

- `define ID STEP...`: declares a **subtask** with the same format as `submit`, without submitting it.
- Step `spawn=ID`: from a running task, submits subtask `ID` to the local queue of the worker running it.
- `steals`: the driver prints `steals <n>`, the total number of steals so far.

### The rules

Each worker has a number from 0 to N-1 (in the order you create them) and a double-ended **local queue**.

1. `submit` (the driver) appends to the end of the **global queue**, as before. The `queue` capacity only applies to this queue.
2. `spawn=ID`, run by a task on worker _i_, appends the subtask to the **back** of _i_'s local queue. It never waits and is never rejected for capacity. If the pool was aborted, the subtask is cancelled right away (`cancelled`); after a `shutdown` it is accepted, because it is part of the work being drained.
3. A worker looking for work checks, in this order:
   1. its own local queue, from the **back**: the **newest** subtask first (LIFO);
   2. the global queue, from the **front**: the oldest task (FIFO);
   3. **steal**: among the **other** workers with a non-empty local queue, pick the one with the **most** tasks (on a tie, the lowest number) and take from the **front** of its queue: that worker's **oldest** task.
   4. if it found nothing: it exits if the pool is closed and **no task is running**; otherwise it waits.
4. Any local queue with at least one task can be stolen from, even if it has only one. A rule requiring two or more would deadlock the first example below, because the only task that can unblock the worker sits alone in its queue.
5. A **steal** is each task taken from another worker's local queue (step 3.3). Taking from the global queue or from your own is not a steal.
6. In `stats`, `queued` counts the tasks in the global queue **and** in every local queue.

```mermaid
---
title: Where worker i looks for work
---
flowchart TD
  start([Free worker]) --> own{Does its local queue have tasks?}
  own -- yes --> lifo[Take the newest: back of its queue]
  own -- no --> global{Does the global queue have tasks?}
  global -- yes --> fifo[Take the oldest from the global queue]
  global -- no --> victim{Does another worker have queued tasks?}
  victim -- yes --> steal[Steal the oldest from the one with most, tie to the lowest number]
  victim -- no --> done{Pool closed and nothing running?}
  done -- yes --> exit([Exit])
  done -- no --> sleep[Wait on the condition variable]
  sleep --> start
```

Why opposite ends? The owner works depth-first (what it just created is still hot in cache) and the thief takes the oldest task, which in a recursive computation tends to be the largest. Also, owner and thief touch different ends of the queue, which reduces collisions; it is the idea behind the [Chase and Lev deque](https://doi.org/10.1145/1073970.1073974 "Dynamic Circular Work-Stealing Deque (SPAA 2005): the owner works at one end and thieves at the other") and the [Blumofe and Leiserson algorithm](https://doi.org/10.1145/324133.324234 "Scheduling Multithreaded Computations by Work Stealing (JACM 1999)").

The exit condition in rule 3.4 is stricter than in the previous stage: a task that is still running can still create subtasks, and maybe only an idle worker can run them.

### Validation

- `define` follows the same rules as `submit`: an id unique across `submit` and `define`, and at least one step.
- `spawn=ID` requires `ID` to be defined with `define` on an **earlier** line. Each defined subtask can appear in **only one** `spawn` step in the whole script. A subtask cannot spawn itself (it is not defined before its own line).
- `wait-started`, `wait-finished` and `await` also accept ids of subtasks defined on earlier lines.
- The report includes the submitted tasks and the subtasks that were actually spawned (or cancelled when spawned). A defined subtask that was never spawned does not appear.

### Example: a steal that prevents a deadlock

```text
pool 2
define 2 open=a
submit 1 spawn=2 wait=a
wait-finished 1
steals
```

```text
steals 1
task 1 ok -
task 2 ok -
summary ok=2 error=0 panic=0 rejected=0 cancelled=0
```

Task 1 puts subtask 2 in its worker's local queue and waits on `a`, which only task 2 opens. Its owner is busy waiting, so the only way out is for the other worker to steal it: `steals 1`. If subtasks went to the global queue, the script would still finish, but with `steals 0`; without stealing, it would never finish.

### Example: the owner takes the newest first

```text
pool 1
define 2 wait=a
define 3 open=a
submit 1 spawn=2 spawn=3
wait-finished 1 2 3
steals
```

With a single worker there are no steals. When task 1 ends, its local queue holds `[2, 3]`: it takes 3 (the newest), which opens `a`, and then 2 goes through without waiting. If it took 2 first, it would block forever. The output starts with `steals 0`.

### How to implement it

- Give each worker a [double-ended queue](ref:deque "A sequence with efficient insertion and removal at both ends"). The simplest option is to guard every queue with the pool's single mutex: it is correct and passes the tests. The high-performance version uses one lock per queue; then make sure counters and snapshots stay consistent.
- A task needs to know which worker runs it in order to `spawn`: pass it a context with the worker number and a reference to the pool.
- When you add a subtask, notify the idle workers: they could steal it.
- `abort` also empties the local queues. A `spawn` after `abort` records the subtask as cancelled.
- Subtasks take no capacity: compare capacity with the global queue only.

### Measure it locally (not assessed)

The tests do not measure contention because it depends on the machine and the scheduler; the steal counter is the metric you can pin down with scenarios. Still, it is worth seeing how it varies:

```sh
{ printf 'pool 4\n'; i=2; s=''; while [ "$i" -le 2001 ]; do printf 'define %d fib=40\n' "$i"; s="$s spawn=$i"; i=$((i + 1)); done; printf 'submit 1%s\nwait-finished 1\nsteals\n' "$s"; } > fanout.txt
time ./.shipcode/app < fanout.txt | grep steals
```

Run it several times: the number of steals changes from run to run. Also compare the time with one global lock against one lock per queue.

### If a test fails

- **`idle-worker-steals-blocking-child` times out**: there is no stealing, idle workers do not wake up when a subtask is created, or you require two tasks before stealing.
- **You get `steals 0` where a steal is expected**: subtasks go to the global queue instead of the local one.
- **`owner-runs-newest-child-first` times out**: the owner takes from the front of its queue.
- **`own-deque-before-global-queue` times out**: you check the global queue before your own.
- **`thief-takes-oldest-task` times out**: the thief takes from the back.
- **`thief-picks-longest-deque` times out, sometimes yes and sometimes no**: you pick the victim by number or at random, not by length. It fails intermittently because which worker takes each task depends on the scheduler.
- **`subtasks-count-as-queued` shows too few `queued`**: you do not count the local queues.
- **`capacity-ignores-subtasks` rejects task 5**: you count subtasks against capacity.
- **`abort-cancels-subtasks` runs the subtasks**: `abort` does not empty the local queues or `spawn` does not check whether the pool was aborted.
- **`shutdown-waits-for-running-spawners` times out**: an idle worker exits while another task is still running and then creates the subtask nobody runs.

### Acceptance criteria

- `idle-worker-steals-blocking-child`: the task that unblocks a worker sits in its own deque and another worker steals it.
- `owner-runs-newest-child-first`: the owner takes the newest subtask first (LIFO).
- `own-deque-before-global-queue`: a worker empties its own deque before the global queue.
- `thief-takes-oldest-task`: the thief takes the oldest subtask (FIFO).
- `thief-picks-longest-deque`: the victim is the worker with the most subtasks in its deque.
- `subtasks-count-as-queued`: subtasks in local deques count as `queued` in `stats`.
- `capacity-ignores-subtasks`: `queue` capacity limits only script submissions, not subtasks.
- `abort-cancels-subtasks`: `abort` also empties local deques and cancels later spawns.
- `shutdown-accepts-subtasks`: with `shutdown`, subtasks spawned while draining still run.
- `shutdown-waits-for-running-spawners`: an idle worker does not exit while a running task may still spawn subtasks.
- `full-pipeline`: integration of a bounded queue, subtasks, errors, panics, `await` and shutdown.
- `error-spawn-undefined-task`: rejects `spawn` of a task not defined earlier.
- `error-spawn-twice`: rejects spawning the same subtask twice.
- `error-define-reuses-id`: rejects `define` with an id already in use.
