## Active expiry

With lazy expiry, an expired key disappears the moment someone touches it. But a cache full of keys that nobody reads again would keep all of them in memory forever. Redis solves it with a second mechanism, **active expiry**: a periodic job that finds expired keys and deletes them in the background. In this stage you add it, and `DBSIZE`, which counts what is actually stored, lets the tests see it working.

### Mental model: a small cleanup cycle, many times per second

Redis runs its cleanup 10 times per second. Each round takes a sample of up to 20 keys **that have a deadline**, deletes the ones that expired and, if many of them were expired, repeats right away; it also limits how long a round may take, so clients never wait for it. Since only keys with a deadline are candidates, keep them in their own collection, apart from the main dictionary: persistent keys are never inspected.

```mermaid
---
title: One round of active expiry
---
flowchart TD
  start[Every 100 ms] --> sample[Take keys that have a deadline]
  sample --> check{Deadline passed?}
  check -- yes --> delete[Delete the key]
  check -- no --> keep[Leave it]
  delete --> more{Many expired and time left?}
  keep --> more
  more -- yes --> sample
  more -- no --> wait[Go back to serving clients]
```

Both mechanisms are needed: active expiry keeps memory under control, and lazy expiry guarantees that no command ever sees an expired key, even between two rounds.

### The contract

- An expired key disappears from the database even if no command reads it: at most one second after its deadline, `DBSIZE` no longer counts it. The tests check it at least 1.4 seconds after the deadline, with up to 50 keys.
- Only expired keys are deleted. Keys without a deadline, and keys whose deadline is still in the future, stay.
- The current deadline is the only one that counts. A key is **not** deleted by an old deadline if, afterwards, `PERSIST` removed it, a plain `SET` replaced the value, `PEXPIRE` pushed it later, or the key was deleted and created again.
- Lists expire the same way as strings.
- Clients keep being served while the cleanup runs.

The test `unread-keys-are-removed` writes ten keys with a 500 ms deadline and, without reading any of them, looks at `DBSIZE` before and after:

```text
A> SET k01 v PX 500
…
A> SET k10 v PX 500
A> DBSIZE
A< +OK\r\n
…
A< :10\r\n
-- sleep 2000
A> DBSIZE
A< :0\r\n
```

(The `…` stands for the lines of `k02` to `k09`, written the same way.) And `recreated-key-survives-old-deadline` shows the trap of stale records:

```text
A> SET k v PX 400
A< +OK\r\n
A> DEL k
A< :1\r\n
A> SET k w
A< +OK\r\n
-- sleep 1000
A> DBSIZE
A< :1\r\n
A> GET k
A< $1\r\nw\r\n
```

### Implementation direction

- Keep a set (or map) of keys that currently have a deadline. Add the key when it gets one; remove it on `PERSIST`, plain `SET`, `DEL` and when the key expires or a list empties.
- In each round, look at keys from that set and delete the expired ones. With the sizes in these tests you may look at all of them every round; Redis's sampling is what keeps it fast with millions of keys.
- If you use a min-heap ordered by deadline, its entries can become stale: before deleting, compare the heap entry with the key's **current** deadline.
- With an event loop, compute the timeout of your wait (`select`/`poll`) so it wakes up for the next round. With threads, run the cycle in its own background thread or goroutine, take the lock for each round and release it between rounds.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET short v PX 300
A: SET long v EX 100
A: SET forever v
sleep 1500
A: DBSIZE
EOF
```

It should print `:2`. With only lazy expiry it prints `:3`.

### Debugging

- `unread-keys-are-removed` still shows `:10`: there is no background cleanup, or it never runs (in an event loop, a wait with no timeout blocks forever when there is no traffic).
- `many-keys-are-removed` leaves some keys: each round looks at too few keys and never repeats.
- `overwrite-cancels-expiry` or `recreated-key-survives-old-deadline` lose the key: an old deadline record deleted it. Check the current deadline before deleting.
- `only-expired-keys-are-removed` deletes persistent keys: the cycle treats "no deadline" as zero.
- Tests time out while the cleanup runs: the cycle keeps the lock (or the loop) busy for too long; limit each round.

### Acceptance criteria

- `unread-keys-are-removed`: ten expired keys that nobody reads disappear from `DBSIZE`.
- `only-expired-keys-are-removed`: expired keys disappear while persistent keys and keys with time left remain.
- `many-keys-are-removed`: fifty expired keys are all deleted without being read.
- `expired-lists-are-removed`: an expired list disappears too.
- `persist-cancels-expiry`: a key that received `PERSIST` is not deleted.
- `overwrite-cancels-expiry`: a key overwritten with a plain `SET` is not deleted by its old deadline.
- `extended-deadline-is-respected`: a deadline moved later with `PEXPIRE` is respected.
- `recreated-key-survives-old-deadline`: a deleted and re-created key does not inherit the old deadline.
