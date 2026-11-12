## Transactions per connection

Your server serves many clients, stores strings and lists, and expires keys in two ways. Sometimes a client needs several commands to run **together**, with no other client's command in between: move an item from one list to another, or write two related keys. [MULTI](https://redis.io/docs/latest/commands/multi/ "Starts a transaction"), [EXEC](https://redis.io/docs/latest/commands/exec/ "Runs every queued command") and [DISCARD](https://redis.io/docs/latest/commands/discard/ "Drops the queued commands") give Redis [transactions](https://redis.io/docs/latest/develop/interact/transactions/ "How Redis groups commands and runs them as one unit").

### Mental model: a queue that lives in the connection

A transaction is **per-connection state**, like the read buffer you already keep. After `MULTI`, that connection stops running commands: it checks each one and puts it in a queue. `EXEC` then runs the whole queue in one go, without letting any other command in, and replies with a single array. Other connections are not affected at all while one of them is queuing.

Running "in one go" is natural in an event loop: it is one more step of the loop. With threads, take the database lock once for the whole `EXEC`, not once per queued command.

There are two kinds of errors, and they behave differently:

- **Errors while queuing**: the command does not exist, or its arity is wrong. The client gets the error immediately and the transaction is marked as failed; `EXEC` will discard it.
- **Errors while executing**: everything else (`WRONGTYPE`, an unknown option of `SET`, an invalid integer…). They are only discovered at `EXEC`, appear as one more element of the array, and do **not** stop the other queued commands. Redis has no rollback.

### The contract

- `MULTI` replies `+OK` and opens a transaction on that connection. A second `MULTI` while one is open replies `-ERR MULTI calls can not be nested` and leaves the transaction as it was.
- Inside a transaction, every command other than `MULTI`, `EXEC` and `DISCARD`:
  - if it is unknown or has the wrong arity, gets the usual error at once and marks the transaction as failed;
  - otherwise replies `+QUEUED` and is stored, without running.
- `EXEC` runs the queued commands in order and replies with an array of their replies (each element is a complete RESP reply, arrays and errors included). An empty transaction replies `*0\r\n`. If the transaction was marked as failed, it replies `-EXECABORT Transaction discarded because of previous errors.` and runs nothing. In both cases the transaction ends.
- `DISCARD` drops the queue and replies `+OK`.
- `EXEC` without an open transaction replies `-ERR EXEC without MULTI`; `DISCARD` without one replies `-ERR DISCARD without MULTI`.
- Queued commands see the data as it is when `EXEC` runs, including writes other clients made after `MULTI`.
- If the connection closes with a transaction open, the transaction is discarded.
- `WATCH` (optimistic locking) is not part of this project.

The test `commands-run-at-exec-time`:

```text
A> SET k before
A< +OK\r\n
A> MULTI
A< +OK\r\n
A> GET k
A< +QUEUED\r\n
B> SET k fromB
B< +OK\r\n
A> EXEC
A< *1\r\n$5\r\nfromB\r\n
```

`option-errors-happen-at-exec`: `SET k v BOGUS` has a valid arity, so it is queued, and its syntax error appears inside the result:

```text
A> MULTI
A< +OK\r\n
A> SET k v BOGUS
A< +QUEUED\r\n
A> SET k ok
A< +QUEUED\r\n
A> EXEC
A< *2\r\n-ERR syntax error\r\n+OK\r\n
A> GET k
A< $2\r\nok\r\n
```

And `exec-reply-nests-arrays` shows that the `EXEC` reply simply concatenates the replies:

```text
A> EXEC
A< *5\r\n:2\r\n*2\r\n$1\r\na\r\n$1\r\nb\r\n:2\r\n$-1\r\n+PONG\r\n
```

### Implementation direction

- Add three fields to your per-connection state: "in a transaction", "failed" and the queue of commands (copy their words; the read buffer will be reused).
- Handle `MULTI`, `EXEC` and `DISCARD` before the general dispatch. For any other command inside a transaction, reuse the lookup and arity check you already have, and queue instead of running.
- Since your command functions return reply bytes, `EXEC` is a loop that concatenates them after an array header.
- Reset the transaction state on `EXEC`, `DISCARD` and when the connection closes.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: MULTI
A: RPUSH l a b
A: GET l
B: GET l
A: EXEC
A: MULTI
A: NOSUCHCMD
A: EXEC
EOF
```

### Debugging

- `transaction-state-is-per-connection` shows `+QUEUED` on `B`: the transaction flag is global instead of per connection.
- `commands-run-at-exec-time` returns `before`: you run each command when it is queued and save its reply.
- `queue-time-errors-abort` returns an array: unknown commands and arity errors must mark the transaction so `EXEC` replies `EXECABORT`.
- `runtime-errors-do-not-abort` or `option-errors-happen-at-exec` reply `EXECABORT`: only queue-time errors abort; everything else is reported inside the array.
- `nested-multi-is-rejected` returns `EXECABORT`: a nested `MULTI` is rejected, but it does not mark the transaction.
- `disconnect-discards-transaction` shows the key on `B`: closing a connection must drop its queue, never run it.

### Acceptance criteria

- `multi-exec-runs-queue`: `MULTI` replies `+OK`, commands reply `+QUEUED` and `EXEC` returns all their replies.
- `empty-transaction`: `EXEC` of an empty transaction returns `*0`.
- `discard-drops-queue`: `DISCARD` replies `+OK` and nothing queued is applied.
- `exec-and-discard-without-multi`: `EXEC` and `DISCARD` without `MULTI` return their errors.
- `nested-multi-is-rejected`: a second `MULTI` is rejected and the transaction still runs.
- `commands-run-at-exec-time`: a queued `GET` sees the value another client wrote before `EXEC`.
- `transaction-state-is-per-connection`: while `A` queues, `B` runs commands directly and has no transaction.
- `runtime-errors-do-not-abort`: a `WRONGTYPE` inside `EXEC` is one element and the other commands still run.
- `queue-time-errors-abort`: an unknown command or a wrong arity while queuing makes `EXEC` reply `EXECABORT`, and nothing is applied.
- `option-errors-happen-at-exec`: an invalid `SET` option appears as an error inside the `EXEC` reply.
- `exec-reply-nests-arrays`: the `EXEC` reply contains integers, arrays, nulls and statuses.
- `pipelined-transaction`: a whole transaction sent as one pipeline gets its four replies.
- `disconnect-discards-transaction`: closing the connection discards its open transaction.
- `lowercase-and-consecutive-transactions`: lowercase `multi`, `exec` and `discard` work, one transaction after another.
- `expiry-commands-inside-transaction`: `SET … EX`, `TTL` and `PERSIST` work inside a transaction.
