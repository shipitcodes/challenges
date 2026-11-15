## Two workers are too many

In production, something external launches `butler work`: a `cron` job every minute, a webhook that receives a message. Sooner or later two of them start at once: `cron` fires while the previous run is still waiting for the model. If both handle the same inbox, both take the same event, both answer, and the person gets the message twice. Or one overwrites what the other stored.

The article's rule is simple: **a single active worker per inbox**. In this stage you guarantee it with a lock file, and you also make sure the worker does not miss the events that arrive while it works.

## The lock

- Before touching the inbox, `butler work` creates a lock file inside `BUTLER_HOME` (for example `worker.lock`) with [exclusive creation](ref:exclusive-create "Python: os.open with O_CREAT | O_EXCL · TypeScript: fs.openSync with the 'wx' flag") and writes its PID inside it.
- If the file already exists and the process with that PID is still alive, another worker is working: write a line containing `inbox busy` to stderr (for example `butler: inbox busy (worker 4242 is running)`), print nothing on stdout, do not touch the inbox, and exit with status **0**. A `cron` job that overlaps the previous run is normal, not an error.
- To find out whether a PID is still alive, send it [signal 0](ref:signal-zero "Python: os.kill(pid, 0) · TypeScript: process.kill(pid, 0)"): it does nothing to the process and only fails if the process does not exist. A permission error means it exists.
- When you finish, by any path (successfully, with a failed run, or with an error), delete the lock. Use `try`/`finally`.
- Validate the environment before taking the lock: a usage error never leaves a forgotten lock behind.

A lock left by a worker that died without deleting it (its PID no longer exists) is dealt with in the next stage. For now you can treat it as busy.

## Events that arrive mid-run

While the worker waits for the model, `butler ingest` keeps recording events: the inbox has no lock for writing, only for handling. What does the worker do with an event that arrives in the middle of a run? The article mentions three options: queue it for the next run, include it in the current one, or interrupt and start over. Here you choose the first:

- The run in progress does not change: its `user` message has already been sent.
- When each run finishes, the worker **reads the inbox again** and continues with the oldest pending event. It only exits when no pending event is left.

Reading it again also protects you from a classic mistake: if the worker saved, at the end, a copy of the inbox it read at startup, it would wipe out the events recorded while it was working.

## Holding the fake model

To test this, the scenario needs to pause the model right while your worker is waiting for it. The harness offers three helpers:

- `model-reply --hold` queues a response that the fake model **holds**: it receives the request, records it, and does not answer until it is released.
- `model-wait N` waits (up to 10 seconds) for request number N to arrive.
- `model-release` releases the held responses.

The scenario launches the worker in the background with its output going to files, waits for the request, does whatever it wants to test, and releases:

```sh
printf 'Hi' | butler ingest chat m1
model-reply --hold <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Hello!\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work > w1.out 2> w1.err &
pid=$!
model-wait 1
butler work
echo "second exit=$?"
model-requests messages 2
model-release
wait $pid || echo "worker exit=$?"
cat w1.out
butler outbox
```

Expected output:

```text
queued e1
second exit=0
request 2: not received
run s1 e1: sent m1
m1 pending "Hello!"
```

The second `butler work` printed nothing, made no request (request 2 came later, from the first worker), and exited with 0; it left `inbox busy` on stderr. This is what an event that arrives mid-run looks like in the worker's output:

```text
run s1 e1: sent m1
run s2 e2: nothing to send
```

`e2` arrived while the model was holding the first request, and the same worker handled it in a second run before exiting.

## Implementation hints

- So that nobody ever sees an empty lock, write your PID and a newline to a temporary file and [link it](ref:link "Python: os.link · TypeScript: fs.linkSync") to the lock's name: the link is atomic and fails if the name already exists. Delete the temporary file afterwards.
- When you delete the lock, check that it is still yours (that it contains your PID).
- To read the inbox again, reuse the function that lists the events: each turn of the worker's loop starts from what is on disk.

## How to test locally

Save the scenario above as `/tmp/busy.sh` and run `sh harness/run.sh < /tmp/busy.sh`. To see the busy message, remove the first worker's stderr redirection or check `w1.err`. Then run `shipcode test`.

## When a test fails

- `second-worker-exits-busy` shows `request 2` from the second worker or `run` twice: the lock does not stop a second worker.
- `second-worker-exits-busy` shows `second exit=1`: being busy is not an error.
- `takes-events-that-arrive-mid-run` does not show `run s2 e2`: read the inbox again after each run.
- `ingest-while-busy` loses `e2` at the end: you are saving a stale copy of the inbox.
- `releases-the-lock-at-exit` ends with `inbox busy`: delete the lock also when a run fails.
- A test hangs until the time limit: your worker does not exit, or the scenario waits for a request that never arrives.

## Acceptance criteria

- A second worker exits with status 0 without handling anything.
- An event that arrives mid-run waits for the next run.
- Recording events works while a worker is handling others.
- Releases the lock on exit, including after a failure.
- While another worker is working, new events stay pending.
