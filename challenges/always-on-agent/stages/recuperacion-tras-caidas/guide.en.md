## The inbox is the source of truth

A worker can die at any moment: the system kills it for using too much memory, someone restarts the machine, the process receives a `kill -9` that cannot be caught. When that happens, two traces are left behind: a lock with the PID of a process that no longer exists, and events in the `running` status that nobody is going to finish.

Since the inbox lives on disk, another worker can pick up the work. In this stage you make it do so without losing events or duplicating messages, and make it recover as well when the one failing is the model.

## The recovery contract

### Orphaned lock

If the lock exists but its PID no longer belongs to a live process, the worker that left it died: delete that lock and take a new one. A lock that is empty or does not contain a PID is orphaned too. From here on, you never treat a lock as busy unless its owner is alive.

### Interrupted events

Once the worker holds the lock, any event in `running` was left by a worker that died. Before handling anything, for each of them, in order of number:

1. Add 1 to its **failure** count.
2. If the failures reach `BUTLER_MAX_ATTEMPTS` (`3` by default), the event becomes `failed`; otherwise, it goes back to `pending`.
3. Print `recover <id>: <status> (failures=<n>)`, for example `recover e1: pending (failures=1)`.

Then the worker carries on as usual and handles the pending events, including the recovered ones. Recovering does not change the exit status, even if an event ends up `failed`: `butler work` exits with 1 only when a run fails or the model fails. `BUTLER_MAX_ATTEMPTS` is validated like `BUTLER_MAX_STEPS`: if it is not a positive integer, `error: BUTLER_MAX_ATTEMPTS must be a positive integer` and status 2, before taking the lock.

### What was not committed did not happen

Since in _One Run per Event_ messages are committed when the run finishes, an interrupted run left nothing in the outbox. When it is retried, the model may call `send_message` again, and the person receives the message **only once**. If you stored each message as soon as the model asked for it, the retry would duplicate it.

The session number of the interrupted run was already reserved, so the retry uses the next one: after a crash in `s1`, you will see `run s2 e1: ...`.

### Model errors

A model error counts as a failure of the batch's events, just like a crash:

| Situation                                                                                 | stderr must contain          |
| ----------------------------------------------------------------------------------------- | ---------------------------- |
| HTTP status outside 200–299 (even if the body is not JSON)                                | `HTTP <status>`              |
| Could not connect, or the connection closed without a response                            | `cannot reach the model API` |
| 2xx body that is not JSON, has no `choices`, an empty `choices`, no `message`, or no text | `invalid response`           |

When one happens, at any step of the run:

- Commit nothing from that run and do not print its `run` line: stdout shows nothing about it.
- Add 1 to the failures of each event in the batch; each one becomes `failed` if it reached `BUTLER_MAX_ATTEMPTS` and `pending` otherwise.
- Write the error to stderr, for example `error: model API returned HTTP 503: Service unavailable`, **stop the worker** without handling the remaining batches, release the lock, and exit with status 1. If the provider is down, trying again only burns attempts; the next `butler work` will try again.

The step limit is not this kind of failure: retrying a run that goes in circles would go in the same circles. That run still marks its events as `failed` without adding failures.

### The inbox shows the failures

`butler inbox` appends ` failures=<n>` to the end of the line of an event with at least one failure, also when it finished successfully: `e1 done chat m1 failures=1`.

## Example

```sh
printf 'Hi' | butler ingest chat m1
model-reply --hold <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"never delivered"}}]}
JSON
butler work > w1.out 2> w1.err &
pid=$!
model-wait 1
kill -9 $pid
wait $pid || true
butler inbox
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Hello again!\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
butler inbox
```

Expected output:

```text
queued e1
e1 running chat m1
recover e1: pending (failures=1)
run s2 e1: sent m1
e1 done chat m1 failures=1
```

`model-wait 1` guarantees that the worker has already marked the event and is waiting for the model when the `kill -9` arrives. The fake model notices that the connection closed and drops the held response, so the next request gets the next queued response.

## Implementation hints

- Order matters: take the lock (resolving an orphaned one), recover the `running` events, and only then start handling.
- With `urllib`, an HTTP 503 arrives as `urllib.error.HTTPError`; in TypeScript, `fetch` does not throw on a 503: check `response.ok`. A dropped connection throws in both.
- When the model fails, do not let the exception escape before you have updated the events: update them, release the lock, and exit.

## How to test locally

Save the example as `/tmp/crash.sh` and run `sh harness/run.sh < /tmp/crash.sh`. For a model error, queue `model-reply 503` with a body such as `{"error":{"code":503,"message":"Service unavailable"}}` and run `butler work || echo "exit=$?"`. Then run `shipcode test`.

## When a test fails

- `recovers-after-kill` shows `inbox busy`: you do not recognize the lock of a dead process.
- `recovers-after-kill` does not show `recover e1`: look for `running` events after taking the lock.
- `crashed-run-commits-nothing` shows `m1` and `m2`: you stored the message before the run finished.
- `model-error-returns-event` leaves the event `running`: update the events before exiting with 1.
- `model-error-stops-the-worker` shows request 2: stop the worker after the first model error.
- `step-limit-is-not-retried` shows `failures=1`: the step limit does not count as a failure.

## Acceptance criteria

- After a `kill -9`, the next worker recovers the event and handles it.
- An interrupted run leaves no messages and does not duplicate them on retry.
- With `BUTLER_MAX_ATTEMPTS=1`, a crash marks the event as failed.
- An HTTP 503 returns the event to pending, counts the failure, and exits with 1.
- After a model error, does not handle the remaining batches.
- After `BUTLER_MAX_ATTEMPTS` errors, the event ends up failed.
- A connection closed without a response counts as a failure.
- A 200 response without `choices` counts as a failure.
- Refuses an invalid `BUTLER_MAX_ATTEMPTS` with status 2.
- The step limit fails the event without counting it as a crash.
