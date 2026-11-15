## Background and periodic snapshots

`SAVE` works, but it stops the whole server while it writes: with a large database, every client waits. Redis normally saves with [BGSAVE](https://redis.io/docs/latest/commands/bgsave/ "Writes a snapshot in the background"), in the background, and triggers it on its own through `save` rules: "if there were at least N changes in the last S seconds, take a snapshot". In this last stage you add both, and your server becomes the Redis promised at the start: a TCP server for many clients, with expiry, transactions and periodic snapshots.

### Mental model: freeze the data, write later

A background snapshot must be a photo of **the instant the command arrived**, even though the file is written while clients keep changing the data. Redis gets that with [fork](https://man7.org/linux/man-pages/man2/fork.2.html "Creates a copy of the process; parent and child share memory pages until one of them writes"): the child process sees the memory frozen at that moment and writes it calmly. Without `fork`, the equivalent is to **copy** the data (or encode the snapshot bytes) at the moment of `BGSAVE`, while no other command can run, and hand that copy to [background work](ref:background-work "Runs a task in parallel with the rest of the program") that writes the file.

To know when to save on its own, the server keeps a **change counter**: each write adds to it, and a successful snapshot subtracts the changes it included. Several times per second, it compares the counter and the time since the last snapshot with the rules.

### The contract

- `BGSAVE` replies `+Background saving started` right away and writes the snapshot in the background, in the same format and place as `SAVE`. Clients are still served while it writes.
- The snapshot contains the data **as it was when `BGSAVE` ran**: writes received afterwards are not in it.
- `--save "S N"` defines a rule: when at least `N` changes have accumulated and at least `S` seconds have passed since the last successful snapshot (or since the server started), start a background snapshot automatically. Several rules go in one string, `--save "3600 1 1 3"`, and any of them is enough. Without `--save`, the server never saves on its own.
- Check the rules at least 10 times per second. The tests leave at least a second and a half of margin.
- Each successful `SET` counts as one change; the tests only count `SET`s. (Like Redis, also count deletions, pushed or popped elements, deadline changes and expired keys.) After a successful snapshot, subtract the changes it included, so the count starts over; changes that arrive while a `BGSAVE` is writing count toward the next one.
- While a background snapshot is running, Redis answers another `SAVE` or `BGSAVE` with `-ERR Background save already in progress`. That case depends on timing and is not assessed.

The test `bgsave-is-point-in-time`:

```text
A> SET a 1
A< +OK\r\n
A> BGSAVE
A< +Background saving started\r\n
A> SET a 2
A< +OK\r\n
A> SET b new
A< +OK\r\n
-- sleep 1000
-- restart
A> GET a
A< $1\r\n1\r\n
A> EXISTS b
A< :0\r\n
```

`save-rule-triggers-snapshot`: with `--save "1 1"`, one change is enough to save after a second, without any `SAVE`:

```text
-- restart --save "1 1"
A> SET a 1
A< +OK\r\n
-- sleep 3500
-- restart
A> GET a
A< $1\r\n1\r\n
```

`change-count-resets-after-save` checks that the counter starts over: after the automatic snapshot, a single `SET` is not enough for the rule `"1 3"`, and it is lost in the crash.

```text
-- restart --save "1 3"
A> SET a 1
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> SET c 3
A< +OK\r\n
-- sleep 3500
A> SET d 4
A< +OK\r\n
-- sleep 2500
-- restart
A> DBSIZE
A< :3\r\n
A> EXISTS d
A< :0\r\n
```

### Implementation direction

- Factor your `SAVE` into two steps: "encode the database to bytes" and "write the bytes to a temporary file and rename it". `BGSAVE` runs the first step immediately and the second one in the background.
- Keep a flag "saving in progress" and, when the background work finishes, update the counter and the time of the last snapshot. Do it under the same lock as the commands, or from the event loop.
- Parse `--save` as pairs of integers. An empty string means no rules.
- Put the rule check in the same periodic cycle as active expiry: it already runs 10 times per second.
- `restart` sends `SIGKILL`: a background write interrupted halfway must not damage the previous snapshot. The temporary file plus rename from the previous stage already guarantees it.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
restart --save "1 2"
A: SET a 1
A: SET b 2
sleep 2500
restart
A: DBSIZE
A: BGSAVE
B: PING
EOF
```

After the second `restart`, `DBSIZE` should be `:2`. By hand you can run your server with `--save "5 1"`, write with `redis-cli`, wait and look at the file in `--dir`.

### Debugging

- `bgsave-is-point-in-time` returns `$1\r\n2\r\n`: the background work reads the live database instead of a copy taken when `BGSAVE` ran.
- `bgsave-replies-and-persists` times out on `B`: `BGSAVE` writes in the foreground and blocks the server, or holds the lock while writing.
- `save-rule-triggers-snapshot` finds nothing after the restart: the rules are never checked, `--save` was not parsed, or the time is measured from the wrong moment.
- `save-rule-needs-enough-changes` restores keys after two `SET`s: you save when any rule's time passes, without checking its number of changes.
- `change-count-resets-after-save` finds `d`: the counter was not reduced after the automatic snapshot.

### Acceptance criteria

- `bgsave-replies-and-persists`: `BGSAVE` replies at once, another client is served meanwhile, and the data is back after a restart.
- `bgsave-is-point-in-time`: `BGSAVE` saves the data as it was when the command ran.
- `save-rule-triggers-snapshot`: the rule `--save "1 1"` writes a snapshot without `SAVE`.
- `save-rule-needs-enough-changes`: with `--save "3600 1 1 3"`, two changes are not saved and three are.
- `change-count-resets-after-save`: after an automatic snapshot the count starts over, and one later change is not saved.
