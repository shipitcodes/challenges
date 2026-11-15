## What a crash leaves behind

You already replay `wal.log` at startup, assuming every byte is intact. A real crash does not respect record boundaries: the process (or the machine) can die halfway through an append and leave a **torn record** at the end of the log, and a damaged disk can flip bytes. The checksum you already write is how you notice. In this stage the tests damage the log between sessions with [dd](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/dd.html "Copies a number of bytes from one file to another; conv=notrunc overwrites in place") and expect your next session to recover the longest valid prefix.

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
dd if=data/wal.log of=cut bs=1 count=44 2>/dev/null
mv cut data/wal.log
kv data <<'EOF'
get a
get b
get c
EOF
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
```

The three records take 15 bytes each, so keeping 44 bytes tears the last one. Expected output (the first three lines are the `ok` of the first session):

```text
ok
ok
ok
value 1
value 2
not_found
wal.log=30
```

## When is a record valid?

Read records from offset 0. At a position `p`, the record is **valid** only if all of these hold:

1. At least 13 bytes remain (the fixed header).
2. `K + V` does not exceed the bytes remaining after the header. Compute it with 64-bit integers: a damaged length can be close to 2³², and two of them can overflow 32 bits.
3. The CRC-32 of bytes `p+4 … p+13+K+V` equals the stored checksum.
4. The kind is 1 or 2.

## Recovery: stop at the first invalid record

Replay applies valid records in order and **stops at the first invalid one**. Everything from that point on is discarded, even if later bytes would form intact records. Then, before reading any command, **truncate `wal.log` to the end of the last valid record**. Recovery is silent: it prints nothing and the session continues normally, also when the session only reads.

This policy is called _point-in-time recovery_ (RocksDB offers it as one of its [WAL recovery modes](https://github.com/facebook/rocksdb/wiki/WAL-Recovery-Modes "RocksDB options for handling corrupted or torn WAL records")). Stopping is the honest choice: after a damaged record you cannot trust its lengths to find the next one, and skipping a gap would apply later writes without an earlier one, a state that never existed.

### Why truncating matters

Imagine you replay correctly but leave the torn bytes in place. The next `put` is appended **after the garbage**; on the following restart replay stops at the garbage again, and the new, acknowledged write is lost. Truncating first means new records always follow valid data:

```text
before:  [put a 1][put b 2][put c|        44 bytes, torn tail
recover: [put a 1][put b 2]               truncated to 30
append:  [put a 1][put b 2][put d 4]      45 bytes, all valid
```

## The cases the tests build

With three 15-byte records at offsets 0, 15 and 30 (fields: checksum `+0`, kind `+4`, key length `+5`, value length `+9`, key `+13`, value `+14`):

- Truncated to 44 or 35 bytes: the tail is incomplete, so `c` is lost.
- Byte 44 (the value of `c`) overwritten: the record is complete, but its checksum fails.
- Byte 29 (the value of `b`) overwritten: replay stops at `b`, so `c` is lost too, although its bytes are intact. The log ends at 15 bytes.
- Bytes 35–38 set to `ff ff ff ff`: the key length of `c` claims about 4 GB. Treat it as incomplete; never allocate a buffer from an unchecked length.
- A log whose 7 bytes are `garbage`: no valid record, empty database, log truncated to 0.
- A record with a correct checksum but kind 9 stops replay.
- A torn `delete`: the delete never happened, so the previous value is still there.

## Implementation direction

- Make replay return the offset where it stopped; [truncating](ref:truncate "Changes the size of a file, discarding bytes past the new end") is then a single call: `File.Truncate` in Go, `File::set_len` in Rust.
- After truncating, make sure your next append lands at the new end of the file.
- Keep the validity check in one function that the tests of every later stage will keep exercising.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
printf 'X' | dd of=data/wal.log bs=1 seek=29 conv=notrunc 2>/dev/null
kv data <<'EOF'
get a
get c
put d 4
EOF
kv data <<'EOF'
get d
EOF
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- The program crashes or runs out of memory on a damaged length: check the remaining size before slicing or allocating.
- A write after a recovery disappears on the next restart: you did not truncate, or you truncated but kept appending at the old offset.
- `c` survives when `b` is damaged: you skip bad records instead of stopping.
- The size check fails on a read-only session: truncation must happen at startup, not only when writing.

## Acceptance criteria

- A record missing its last byte is discarded and the WAL is truncated.
- A partial record header is discarded.
- A complete record with a wrong checksum is discarded.
- Replay stops at the first invalid record even if later ones are intact.
- Writes after a recovery are not hidden behind the discarded bytes.
- A WAL with no valid record recovers an empty database.
- An impossible length is treated as an incomplete record.
- A record with a valid checksum but an unknown kind stops replay.
- A torn delete record leaves the previous value.
- Read-only sessions after a recovery keep the same state.
