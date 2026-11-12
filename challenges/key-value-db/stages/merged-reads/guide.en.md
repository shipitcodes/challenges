## One key, many versions

You already flush the memtable into verified SSTables and read keys back. As soon as a key is written again after a flush, its versions are scattered: an old value in one table, a tombstone in a newer one, a fresh value in the memtable. This stage defines which version a `get` returns: **the newest one**, and a tombstone counts as a version.

## The search order

An LSM engine never edits old files, so recency comes from _where_ a version lives:

1. The **memtable**: the newest writes.
2. The **L0 tables**, from the highest id (newest flush) to the lowest.
3. Deeper levels (L1, L2, …), which the compaction stages create. Each of those levels holds at most one table, and a lower level number is always newer.

Search the sources in that order and **stop at the first one that contains the key**:

- a value answers `value <value>`;
- a tombstone answers `not_found` immediately, without looking at older sources, because the key was deleted after those versions were written.

If no source has the key, answer `not_found`. `tables` already prints the tables in this order.

```mermaid
---
title: Read path of get
---
flowchart LR
  mem{memtable has key?} -- value or tombstone --> answer[answer]
  mem -- no --> t3{newest table?}
  t3 -- value or tombstone --> answer
  t3 -- no --> t2{older table?}
  t2 -- value or tombstone --> answer
  t2 -- no --> nf[not_found]
```

## A key's history

This scenario writes four versions of `x`, each separated by a flush (each session has exactly four mutations of distinct keys, so each one flushes):

```sh
kv data <<'EOF'
put x 1
put p 1
put q 1
put r 1
EOF
kv data <<'EOF'
delete x
put s 2
put t 2
put u 2
EOF
kv data <<'EOF'
put x 3
put v 3
put w 3
put y 3
EOF
kv data <<'EOF'
get x
delete x
get x
EOF
```

After the three sessions, `000001.sst` has `x = 1`, `000002.sst` has a tombstone and `000003.sst` has `x = 3`, so the first `get x` returns `value 3`. The `delete x` stores a tombstone in the memtable, which now shadows every table: the second `get x` answers `not_found`, and so does a new process, because the WAL replays the tombstone into the memtable. The output of the last session is:

```text
value 3
ok
not_found
```

## Implementation direction

- Return a three-way result from each source: "value", "tombstone" or "absent". Only "absent" continues the search.
- Keep the list of tables sorted in search order (level ascending, then id descending) every time you add one; compaction will add tables at deeper levels.
- Within one table a key appears at most once, so a table answers as soon as it finds the key.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a old
put b 2
put c 3
put d 4
EOF
kv data <<'EOF'
put a new
get a
EOF
kv data <<'EOF'
tables
get a
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- Old values come back: you search tables from the oldest one, or the memtable after the tables.
- A deleted key reappears: a tombstone was treated as "keep looking".
- Results change after a restart: the replayed memtable is not searched first, or tombstones are not replayed.
- Wrong order with ten or more tables: compare ids as numbers (zero padding makes string comparison work too, but only with exactly six digits).

## Acceptance criteria

- A newer value in the memtable hides the table value.
- The newest table wins over older tables.
- A tombstone in the memtable hides a flushed value.
- A tombstone in a newer table hides an older table value.
- A value in a newer table wins over an older tombstone.
- A memtable put wins over a flushed tombstone.
- A key that only exists in the oldest table is found.
- A key absent from every source is not found.
- Each step of a key's history across tables and memtable is honored.
