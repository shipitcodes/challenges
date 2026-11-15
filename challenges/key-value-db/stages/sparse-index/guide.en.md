## Stop scanning the table

You already read the right version of a key across the memtable and every table. But to find a key inside a table you walk its blocks from the start: a lookup in the last block of a large table reads the whole table. A **sparse index** fixes that: one entry per block, with the block's first key and position. It is small enough to keep in memory, and a binary search over it tells you the **only block** that can contain a key. From this stage on, a table lookup reads at most one block, and a new counter proves it.

## The index section

Right after the data blocks, write one index entry per data block, in block order, followed by the CRC-32 of all the entries:

```text
first key length K (4) | first key (K bytes) | block offset (4) | block size (4)
… one entry per block …
crc32 of every index entry (4)
```

The block offset is where the block's payload-length field starts; the block size is the whole block, `8 + P`. The footer's index offset still equals the length of the data blocks; the filter offset now points just after the index section (the filter section is still empty).

For the table with values of 54, 53, 1 and 1 bytes from the flush stage, the blocks are `[a]` at 0 (72 bytes), `[b, c]` at 72 (82 bytes) and `[d]` at 154 (19 bytes). Its index section is 43 bytes:

```text
01 00 00 00 61 00 00 00 00 48 00 00 00   "a", offset 0,   size 72
01 00 00 00 62 48 00 00 00 52 00 00 00   "b", offset 72,  size 82
01 00 00 00 64 9a 00 00 00 13 00 00 00   "d", offset 154, size 19
4d 30 6f be                              crc32 of the 39 bytes above
```

and the footer says index offset 173, filter offset 216. It is _sparse_ because only the first key of each block is indexed, not every key.

At startup, read the index section of every table into memory and check its CRC-32. A mismatch (or an entry that does not fit) is as fatal as a bad footer: `error: corrupt table <file name>` on stderr and exit code 1.

## Lookups with the index

To look a key up in one table:

1. Binary search the index for the **last block whose first key is ≤ the key**.
2. If there is none (the key is smaller than the table's first key), the key is not in this table: go to the next source **without reading anything**.
3. Otherwise read and verify exactly that block, and look for the key in it. If it is not there, it is not in the table.

```mermaid
---
title: Sparse index over four blocks
---
flowchart LR
  idx[index in memory: a, b, c, d] -->|"get c: last first key ≤ c"| b3[read only the block that starts at c]
  idx -->|"get 0: smaller than a"| skip[skip the table]
```

Because only the needed block is read, damage in another block no longer matters to that lookup.

## The `stat` command and `blocks_read`

`stat <name>` prints one counter of the current session as `<name> <value>`. The first counter is `blocks_read`: the number of data blocks that `get` commands have read from tables in this session. Every session starts at 0; scans (a later stage) do not count. A missing name, an unknown name or extra arguments answer `error bad arguments`.

With four entries whose values have 55 bytes, every entry (65 bytes) closes its own block, so the table has four blocks:

```sh
kv data <<'EOF'
put a AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
put b BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB
put c CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC
put d DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD
EOF
kv data <<'EOF'
get d
stat blocks_read
get 0
stat blocks_read
EOF
```

The second session prints `value DDD…` (55 `D`), `blocks_read 1`, `not_found` and `blocks_read 1`: `0` sorts before `a`, so no block is read. A lookup answered by the memtable reads no block either, and a key found in the newest table never touches older ones.

## Implementation direction

- Keep, per table, a vector of `(first key, offset, size)` loaded at startup. A [binary search](ref:binary-search "Finds the first position where a predicate becomes true") over it is one call: `sort.Search` in Go, `partition_point` in Rust.
- Build the index while you build the blocks: you know each block's first key, offset and size when you close it.
- Make the counter part of the engine, incremented exactly where a data block is read.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
put b BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB
put c CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC
put d DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD
EOF
printf '#' | dd of=data/000001.sst bs=1 seek=20 conv=notrunc 2>/dev/null
kv data <<'EOF'
get d
get a
stat blocks_read
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `blocks_read 4` for the last key: you still walk the blocks from the beginning.
- The lookup misses a key that is the first key of a block: your search finds the last block whose first key is `<` instead of `≤`.
- `data and index different`: check the size field (whole block, `8 + P`) and that the CRC covers every index entry but not itself.
- Counters survive a restart: they are per session and must start at 0.

## Acceptance criteria

- The index block lists first key, offset and size of every data block.
- A lookup in the last block reads exactly one block.
- Every table lookup adds one block to the session counter.
- A key smaller than the first indexed key reads no block.
- A key answered by the memtable reads no block.
- A key found in the newest table does not touch older tables.
- A newer table whose keys are all larger is skipped without reading.
- Damage in a block the index skips does not affect the lookup.
- `blocks_read` starts at 0 in every session.
- `stat` takes exactly one known counter name.
- A damaged index block stops startup.
