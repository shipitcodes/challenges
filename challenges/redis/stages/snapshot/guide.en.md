## Snapshots and restart

Everything your server stores lives in memory: if the process dies, the data dies with it. Redis offers persistence through **snapshots**: it writes the whole database to a file and, on the next start, loads it again ([Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/ "How Redis stores its data on disk and what each method risks")). In this stage you add [SAVE](https://redis.io/docs/latest/commands/save/ "Writes a snapshot synchronously") and the load at startup, and you finally use the `--dir` and `--dbfilename` options you have been receiving since the first stage.

### Mental model: a photo, not a diary

A snapshot is a photo of the database at one instant. Whatever happens after the photo is lost if the server crashes before the next one. That is the trade-off: snapshots are compact and fast to load, but they do not protect the last writes. (Redis's other method, the append-only file, logs every write; it is not part of this project.)

```mermaid
---
title: Saving and restoring a snapshot
---
sequenceDiagram
  participant C as Client
  participant S as Server
  participant D as Disk
  C->>S: SAVE
  S->>D: write every key to a temporary file
  S->>D: rename it to dir/dbfilename
  S-->>C: +OK
  Note over S: the process is killed
  S->>D: on start, read dir/dbfilename
  Note over S: skip expired keys, then listen
  C->>S: GET key
  S-->>C: the saved value
```

### The contract

- `SAVE` writes the whole database to the file `DBFILENAME` inside the directory `DIR` (both from the command line) and replies `+OK` **after** the file is complete. It takes no arguments: `SAVE now` returns the arity error for `'save'`.
- When the server starts, before accepting connections, it loads that file if it exists. If it does not exist, the database starts empty.
- A snapshot contains strings and lists (with their order), arbitrary bytes in keys and values (empty ones included) and each key's deadline.
- Deadlines are absolute instants: they keep counting while the server is down. A key whose deadline passed before loading is not loaded; a key that still has time left keeps exactly its original deadline.
- Each `SAVE` replaces the previous snapshot completely.
- Writes after the last `SAVE` are lost when the server dies. In the tests, `restart` kills the server with `SIGKILL`, without giving it a chance to save anything.
- Only `--dir` decides where the file lives: the harness starts every process from a new, empty working directory, so a file written to the current directory will not be there after a restart.
- The file format is yours. The tests never read it: they only check what a restarted server answers. Real Redis uses its binary RDB format; below there is a simple format that reuses your RESP code.
- Redis rejects `SAVE` inside `MULTI` with `Command not allowed inside a transaction`; that case is not assessed.

The test `unsaved-writes-are-lost`:

```text
A> SET a 1
A< +OK\r\n
A> SAVE
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> DEL a
A< :1\r\n
-- restart
A> GET a
A< $1\r\n1\r\n
A> GET b
A< $-1\r\n
```

`deadlines-are-absolute` saves a key with 4 seconds left, waits 1.5 seconds, restarts and checks that the key still expires on time. If you stored "time left" instead of the instant, the key would live 1.5 seconds longer than it should:

```text
A> SET k v PX 4000
A< +OK\r\n
A> SAVE
A< +OK\r\n
-- sleep 1500
-- restart
A> GET k
A< $1\r\nv\r\n
-- sleep 3000
A> GET k
A< $-1\r\n
```

### A suggested format

RESP already knows how to write any bytes with their length, so a snapshot can be one header line followed by one RESP array per key:

```text
+SHIPCODE-REDIS 1\r\n
*4\r\n$6\r\nstring\r\n$3\r\nkey\r\n:-1\r\n$5\r\nvalue\r\n
*4\r\n$4\r\nlist\r\n$1\r\nl\r\n:1767225600000\r\n*2\r\n$1\r\na\r\n$1\r\nb\r\n
```

Each record holds the type, the key, the deadline in Unix milliseconds (`-1` when there is none) and the value: a bulk string for strings, an array of bulk strings for lists. The header lets you reject a file that is not yours. To read it back you need a small reader for those three value types; it is the same idea as your request parser.

### Implementation direction

- Write the snapshot to a temporary file in the same directory and then rename it over the final name ([atomic rename](ref:atomic-rename "Replaces the destination in one step: readers see the old file or the new one, never half of each")). A crash in the middle of `SAVE` then never leaves a half-written snapshot.
- Skip keys that are already expired when you write, and again when you load.
- Load before you start listening: the harness considers the server ready as soon as the port accepts connections.
- If the file exists but cannot be read, print an `error:` on stderr and exit with code 1, as Redis does; never start silently with an empty database.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET greeting hola
A: RPUSH l a "b c"
A: SET temp v EX 100
A: SAVE
A: SET lost v
restart
A: GET greeting
A: LRANGE l 0 -1
range A 95 100 TTL temp
A: GET lost
EOF
```

### Debugging

- Every restart starts empty: you write to the current directory instead of `--dir`, or you load before parsing the options.
- `the server exited before accepting connections` after `restart`: your loader fails on your own file. Check lengths in bytes and binary values such as `\x00` (`binary-data-survives-restart`).
- `dbfilename-is-honored` finds `a` with `other.rdb`: the file name is hard-coded.
- `deadlines-are-absolute` still returns the value at the end: you saved the time left and restarted the countdown when loading.
- `expired-keys-are-not-restored` shows `DBSIZE` 2: filter expired keys when loading.
- `save-replaces-previous-snapshot` still finds `a`: you append to the old file instead of replacing it.

### Acceptance criteria

- `save-and-restart-restores-strings`: strings saved with `SAVE` are back after a restart.
- `restart-without-snapshot-is-empty`: without `SAVE`, the restarted server is empty.
- `unsaved-writes-are-lost`: writes after the last `SAVE` are lost in a crash.
- `save-replaces-previous-snapshot`: a new `SAVE` replaces the previous snapshot.
- `lists-survive-restart`: lists keep their elements, order and type.
- `binary-data-survives-restart`: keys and values with `\r\n`, zero bytes and empty strings survive.
- `ttl-survives-restart`: a deadline survives the restart and a persistent key stays persistent.
- `expired-keys-are-not-restored`: keys that expired while the server was down are not loaded.
- `deadlines-are-absolute`: a restored deadline keeps counting from the original instant.
- `dbfilename-is-honored`: the snapshot is the file named by `--dbfilename` inside `--dir`.
- `save-arity-and-empty-database`: `SAVE now` returns the arity error, and an empty database restarts empty.
- `many-keys-survive-restart`: twenty-five keys survive a restart.
