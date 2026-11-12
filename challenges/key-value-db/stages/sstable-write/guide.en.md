## From memtable to SSTable

You already keep a sorted memtable with tombstones, protected by the WAL. A memtable cannot grow forever, and replaying an ever-longer log makes every startup slower. So when the memtable fills up, the engine **flushes** it: it writes its entries, in order, to an immutable **SSTable** (sorted string table) and starts over with an empty memtable and an empty WAL. The data now lives in the table, and `get` has to keep finding it there.

## When and how to flush

After applying a `put` or `delete` to the memtable, if the memtable holds **4 entries** (distinct keys, tombstones included), flush it before answering `ok`:

1. Write the table to a temporary file in the data directory, [sync](ref:fsync "Flushes the file's contents to the storage device") it, and [rename](ref:rename "Atomically replaces or creates a path with another file") it to its final name. A reader never sees a half-written table under a valid name.
2. Truncate `wal.log` to 0 bytes: its records are now in the table.
3. Clear the memtable.

If the process dies between steps 1 and 2, the WAL still holds records that are also in the table. Replaying them is harmless: the memtable gets the same values the table has.

Overwrites do not fill the memtable: `put a 1`, `put a 2`, `put b 1`, `put b 2`, `put c 1` leave three entries and no table.

### Table names

Tables are named with a 6-digit, zero-padded decimal id: `000001.sst`, `000002.sst`… At startup the next id is 1 plus the largest id among the files named exactly `NNNNNN.sst` in the directory (1 when there is none); each new table takes the next id. After every command the directory holds only `wal.log` and the live tables: no temporary file may remain, because the tests list the directory with `ls`.

## The table format

All integers are unsigned 32-bit little-endian. A table is a sequence of sections:

```text
data block 0 … data block n-1   this stage
index section                   stage sparse-index (empty for now)
filter section                  stage bloom-filter (empty for now)
footer, 20 bytes                this stage
```

**Entries** use the WAL record layout without the checksum: `kind` (1 value, 2 tombstone), key length `K`, value length `V` (0 for a tombstone), key, value, so `9 + K + V` bytes.

**Data blocks.** Take the entries in key order and append them to the current block's _payload_. After appending an entry, if the payload has **64 bytes or more**, close the block; the last block closes with whatever is left. A closed block is written as:

```text
payload length P (4 bytes) | payload (P bytes) | crc32 of the payload (4 bytes)
```

For `put d 4`, `put b 2`, `delete c`, `put a 1` the four entries take 43 bytes, so there is one block of 51 bytes:

```text
2b 00 00 00                                  P = 43
01 01 00 00 00 01 00 00 00 61 31             a = 1
01 01 00 00 00 01 00 00 00 62 32             b = 2
02 01 00 00 00 00 00 00 00 63                c, tombstone
01 01 00 00 00 01 00 00 00 64 34             d = 4
a9 2a a9 82                                  crc32 of the 43 payload bytes
```

The 64-byte rule is checked **after** each entry, so one large entry can close a block by itself. With values of 54, 53, 1 and 1 bytes for `a`, `b`, `c` and `d`, the entries take 64, 63, 11 and 11 bytes and the blocks are `[a]`, `[b, c]` and `[d]`.

**Footer.** The last 20 bytes of every table:

```text
index offset (4) | filter offset (4) | entry count (4) | level (4) | "LSM1"
```

For now both offsets equal the length of the data blocks (the index and filter sections are empty), the level is 0 for every flushed table, and the magic is the four ASCII bytes `LSM1`. Stages sparse-index and bloom-filter fill the two empty sections; the data blocks never move.

## Reading flushed keys

`get` now searches the memtable first and then the tables. To search a table, walk its data blocks from offset 0 up to the index offset (each block starts with its payload length) and decode the entries. Entries are sorted, so you can stop at the first key larger than the one you look for. A tombstone means `not_found`.

In this stage the tests never keep two versions of the same key in different places (memtable and table, or two tables); choosing the right version is the subject of the merged-reads stage.

## The `tables` command

`tables` (no arguments) lists the live tables in **search order** (for now, newest id first), then `end <count>`:

```text
L<level> <file name> <entry count>
end <count>
```

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
tables
put d 4
tables
memtable
EOF
ls data
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
```

```text
ok
ok
ok
end 0
ok
L0 000001.sst 4
end 1
end 0
000001.sst
wal.log
wal.log=0
```

At startup, find the tables and read their footers (level and entry count come from there). Validating damaged tables is the next stage.

```mermaid
---
title: Flush
---
flowchart LR
  mem[memtable reaches 4 entries] --> tmp[write sorted blocks and footer to a temporary file]
  tmp --> sync[sync and rename to NNNNNN.sst]
  sync --> wal[truncate wal.log]
  wal --> clear[clear the memtable]
```

## Implementation direction

- Write a function that turns sorted entries into table bytes; flush and the later compaction both use it. Keep block building separate from file writing.
- Keep the list of open tables in memory with their id, level, entry count and contents (reading whole files is fine at this size).
- Make sure `tables` and `ls` agree: the temporary file must be renamed, never left behind.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put d 4
put b 2
delete c
put a 1
tables
EOF
od -A d -t x1 data/000001.sst
kv data <<'EOF'
get a
get c
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `data blocks different`: check the order of entries, the payload length (it does not include its own 4 bytes or the checksum) and the tombstone encoding (`V = 0`, no value bytes).
- Blocks split in the wrong place: the check is "payload length ≥ 64" after appending, not "would exceed 64".
- `000001.sst` reappears after a restart: the id counter must start at the largest existing id plus one.
- The WAL still has records after a flush, or keys reappear in the memtable on restart: you forgot to truncate the WAL.

## Acceptance criteria

- The fourth memtable entry flushes it to `000001.sst` and empties the WAL.
- Overwriting keys does not grow the memtable.
- A tombstone occupies a memtable slot and is flushed.
- A flush writes sorted entries in one checksummed block.
- A block closes once its payload reaches 64 bytes.
- Flushed keys are still found by `get` in the same session.
- A new process reads flushed keys from the table.
- Each flush creates a new L0 table, listed newest first.
- Table ids continue after a restart.
- Writes after a flush go to a fresh memtable and WAL.
- Entries replayed from the WAL count toward the flush.
