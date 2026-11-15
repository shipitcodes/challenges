## Results you can await and errors that reach their destination

So far every task ends well. Real tasks fail in two ways: they return an error in an orderly way, or they blow up (a panic or an exception). A usable pool has to **catch both**, **deliver each result to whoever asks for that task** and **keep all of its workers alive**. To ask for a specific result you add `await`: this script's version of a [future](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Future.html "A placeholder for the result of an asynchronous task; get() waits until it is ready") queried with `get()`.

### New steps

- `fail=MSG`: the task ends with an **error**, returned as a value by the task's function. The report shows it as `task <id> error MSG`.
- `panic=MSG`: the task's code **blows up**: in Rust with `panic!`, in C++ by throwing an exception, in Go with `panic`. The pool catches it and the report shows `task <id> panic MSG`.
- In both cases the remaining steps of that task do **not** run and its value is discarded. `MSG` follows the same rules as gate names: 1 to 32 characters from `a-z`, `0-9` and `-`.

A task that ended with an error or a panic counts as `finished` in `stats`, and in the summary's `error` and `panic` counters.

### New command: `await`

```text
await <id>
```

The driver waits until the task reaches a final state and prints, at that moment:

```text
await <id> <status> <detail>
```

with the same status and detail its `task` line will have in the report. If the task already finished, it prints at once; if it was rejected, it prints `await <id> rejected full` without waiting. It takes exactly one id, submitted on an earlier line. `await` lines come out in script order, not in the order tasks finish.

The exit code is still 0: a failing task is data in the report, not a program error.

### Complete example

```text
pool 2
submit 1 fib=10
submit 2 fail=disk-full
submit 3 fib=11
await 2
await 1
await 3
```

```text
await 2 error disk-full
await 1 ok 55
await 3 ok 89
task 1 ok 55
task 2 error disk-full
task 3 ok 89
summary ok=2 error=1 panic=0 rejected=0 cancelled=0
```

And a panic with a single worker, which must survive to run task 2:

```text
pool 1
submit 1 panic=boom
submit 2 fib=12
await 1
await 2
```

```text
await 1 panic boom
await 2 ok 144
task 1 panic boom
task 2 ok 144
summary ok=1 error=0 panic=1 rejected=0 cancelled=0
```

### How to implement it

- Make a task a function that returns either a result or an error: in Rust, a closure returning a `Result`; in Go, a `func` returning `(value, error)`; in C++, a function returning a result struct. The `fail` step returns the error; the `panic` step really blows up.
- The worker runs each task inside a [panic-catching block](ref:catch-panic "Captures a panic or an exception so it does not end the thread or the process") and turns what it catches into the `panic` result:
  - Rust: `std::panic::catch_unwind` with the closure wrapped in `AssertUnwindSafe`. The message arrives as a `String` or a `&str`; read it with `downcast_ref`. The default hook prints the panic on stderr, which is allowed; you can silence it with [`std::panic::set_hook`](https://doc.rust-lang.org/std/panic/fn.set_hook.html "Replaces the function that runs when a panic happens").
  - C++: a `try` / `catch (const std::exception& e)` around the task; the message is `e.what()`. An exception escaping a `std::thread`'s function calls `std::terminate` and kills the process.
  - Go: `recover()` only works inside a deferred function of the **same** goroutine that panicked. Wrap each run in a small function with its own `defer`; an unrecovered panic ends the whole program.
- Store the result by id and notify through your condition variable: `await` is `wait-finished` plus reading that result. That way each consumer gets its own task's result and not another one's.
- Never run a task while holding the pool lock. In Rust, a panic while a `MutexGuard` is alive poisons the mutex (`PoisonError`) and later `lock()` calls fail.

### Validation errors

In addition to the earlier ones, with `error: line N:`: `fail=` or `panic=` without a message or with characters that are not allowed, `await` without an id or with more than one, and `await` of an id not submitted on an earlier line.

### Try it locally

```sh
printf 'pool 1\nsubmit 1 panic=boom\nsubmit 2 fib=12\nawait 1\nawait 2\n' | ./.shipcode/app
echo "exit=$?"
printf 'pool 1\nsubmit 1 fib=5 fail=late sleep=5000\nsubmit 2 fib=6\nawait 1\nawait 2\n' | ./.shipcode/app
```

The first one must end with `exit=0`. The second must finish right away: the `sleep=5000` never runs.

### If a test fails

- **`panic-is-caught-worker-survives` times out or the process exits with another code**: the panic killed the worker (or the program) and nobody ran task 2.
- **`panics-keep-every-worker` times out**: after two panics the pool has fewer workers; tasks 3 and 4 need two at once.
- **`failure-skips-remaining-steps` times out**: you keep running steps after `fail` or `panic`.
- **`await` lines come out in another order**: you print them when tasks finish, not when the driver runs each `await`.
- **The exit code is not 0**: you treat a task error as a program error.
- **`PoisonError` in Rust**: a task panicked while its thread held a lock.

### Acceptance criteria

- `await-delivers-the-value`: `await` prints that task's result as soon as it finishes.
- `error-reaches-its-awaiter`: a task's error reaches its own `await`, not the others.
- `panic-is-caught-worker-survives`: a panic is caught and the only worker continues with the next task.
- `panics-keep-every-worker`: after two panics both workers still run at the same time.
- `failure-skips-remaining-steps`: steps after `fail` or `panic` never run.
- `await-a-rejected-task`: `await` on a rejected submission returns at once with `rejected`.
- `awaits-print-in-script-order`: `await` lines follow script order, not completion order.
- `summary-counts-each-outcome`: the report and summary distinguish `ok`, `error` and `panic`.
- `await-twice`: awaiting the same task twice returns the same result.
- `error-empty-fail-message`: rejects `fail=` without a message.
- `error-await-two-ids`: rejects `await` with more than one id.
- `error-await-unknown-task`: rejects `await` of an id not submitted earlier.
