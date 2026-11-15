## Surviving the end of the process

You already have an exact command session whose data disappears when the process exits. From this stage on, **every test runs several sessions over the same directory**: each `kv data` is a new process, so whatever the previous session did must be on disk. The classic first step is a **write-ahead log** (WAL): before a mutation is acknowledged, it is appended to a log; at startup, the log is replayed to rebuild the in-memory state.

```sh
kv data <<'EOF'
put city lima
EOF
kv data <<'EOF'
get city
EOF
```

```text
ok
value lima
```

## Startup and the data directory

When a session starts, before reading any command:

1. If `<dir>` does not exist, create it (one directory; its parent always exists in the tests).
2. If `<dir>/wal.log` does not exist, create it empty.
3. Read `wal.log` from the beginning and apply every record in order: a put sets the key, a delete removes it. In this stage you may assume the log is intact; the next stage deals with damage.

So `kv data </dev/null` leaves a directory `data` containing exactly one empty file, `wal.log`. Do not create other files in the directory: later tests list it with `ls`.

## The record format

`wal.log` is a sequence of records. Integers are unsigned 32-bit **little-endian**:

```text
offset  size  field
0       4     crc32 of bytes 4 .. end of record
4       1     kind: 1 = put, 2 = delete
5       4     key length K
9       4     value length V (0 for a delete)
13      K     key bytes
13+K    V     value bytes
```

A record takes `13 + K + V` bytes. For `put a 1` the 15 bytes are:

```text
6b 8c af a3   crc32 of the 11 bytes that follow
01            kind put
01 00 00 00   K = 1
01 00 00 00   V = 1
61            "a"
31            "1"
```

and `delete key` is `4a 4c dd 7b 02 03 00 00 00 00 00 00 00 6b 65 79` (16 bytes). An overwrite does not edit an old record: it appends a new one, and replay applies records in order, so the last one wins.

### The checksum

The checksum is [CRC-32 IEEE](https://www.rfc-editor.org/rfc/rfc1952#section-8 "The CRC used by gzip, zlib and Ethernet: reflected polynomial 0xEDB88320, initial value and final XOR 0xFFFFFFFF"), the same one zlib computes. Go has an [implementation](ref:crc32 "Ready-made CRC-32 with the IEEE polynomial") in its standard library, `crc32.ChecksumIEEE`; the Rust starter ships `src/crc32.rs` with `crc32::checksum(&bytes)`, because Rust's standard library has none. Check value: the CRC-32 of the ASCII bytes `123456789` is `0xcbf43926`. The checksum covers the kind, both lengths, the key and the value, not its own four bytes. You will rely on it in the next stage to detect a torn write.

## The write rule

For every `put` and `delete`, in this order:

1. Append the whole record to `wal.log` with one write.
2. Apply the change to the in-memory map.
3. Answer `ok`.

`get` and rejected commands (unknown command, bad arguments) write nothing. Open the log for appending at the current end: never truncate it when a session starts.

### What a write actually guarantees

Once your `write` returns, the bytes are in the operating system's page cache: they survive the death of **your process**, which is what these tests simulate. They do not yet survive a **power cut**: that needs [fsync](https://man7.org/linux/man-pages/man2/fsync.2.html "Blocks until the file's data reaches the storage device"), which is much slower. Production engines let the caller choose: LevelDB's default does not sync each write, and its `sync = true` option does; many databases batch several writes per fsync (_group commit_). In this project, [sync](ref:fsync "Flushes the file's contents to the storage device") the WAL at least once before the session ends. No test can cut the power, so the tests check the order and the bytes of your writes, not the fsync itself.

```mermaid
---
title: Write path
---
flowchart LR
  cmd[put or delete] --> wal[append record to wal.log]
  wal --> mem[update the map]
  mem --> ok[answer ok]
```

## Implementation direction

- Open the file for reading and writing, create it if missing, and move to its end before the first append. [Explicit open options](ref:open-file "Opens a file with read, write and create flags chosen by you") do that: `os.OpenFile` with `O_RDWR|O_CREATE` in Go, `OpenOptions` with `read`, `write` and `create` in Rust.
- Encode integers with [little-endian helpers](ref:little-endian "Converts an integer to and from its little-endian bytes") rather than by hand.
- Build the record in a byte buffer and write it with a single call. Even then, a crash in the middle of the write can leave only the first part of the record on disk: the next stage teaches your replay to notice.
- Replay can read the whole file into memory; files in this project are small.

## How to test locally

The tests rebuild the expected bytes with `printf` octal escapes and compare them with [cmp](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/cmp.html "Compares two files byte by byte; -s only sets the exit status"):

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
EOF
printf 'k\214\257\243\001\001\000\000\000\001\000\000\000a1' > want
cmp -s data/wal.log want && echo "wal.log same" || echo "wal.log different"
od -A d -t x1 data/wal.log
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

The `od` line is only for you: it prints each byte in hexadecimal so you can compare it with the layout above.

## Debugging tips

- The value is gone after a restart: the log is opened with truncation, or replay is missing.
- `wal.log different`: compare with `od`. Usual causes: big-endian integers, a checksum that also covers its own field, or lengths counted in characters instead of bytes.
- The file grows by more than `13 + K + V`: you also log `get` or failed commands.
- A record appears twice: you appended the replayed records back to the log at startup.

## Acceptance criteria

- A put is visible from a new process.
- The first session creates the directory and an empty `wal.log`.
- A put appends one exact checksummed record.
- A delete appends a kind 2 record without a value.
- Every mutation appends `13 + key + value` bytes, overwrites included.
- Replay applies records in order, so the last put wins.
- A delete is replayed after restart.
- `get` and rejected commands write nothing to the WAL.
- An empty value is logged with length 0 and replayed.
- Each session appends to the same log.
