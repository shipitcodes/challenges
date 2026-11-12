## Deletes that eventually free space

You already compact L0 into levels and cascade down when a level overflows, keeping every winning tombstone. That is correct, but deleted keys never really leave the disk: a database where you delete everything still keeps one tombstone per key forever. This stage adds the rule that lets compaction **purge** tombstones, and only when it is safe.

## When a tombstone can go

A tombstone exists to hide older versions of its key. Those older versions can only live in **deeper** levels than the tombstone. So, when a merge writes its output to level `n`:

- If **no table exists at any level deeper than `n`**, nothing below can still hold the key: drop every winning tombstone. The older versions it hid are already gone, because the merge keeps only the newest version of each key.
- Otherwise keep the tombstone in the output: a deeper level may still have a value it must hide.

If dropping tombstones leaves the output with **no entries**, write no file at all; the level becomes empty. Flushes never drop tombstones: an L0 table always keeps them.

Dropping a tombstone too early is the classic _resurrection_ bug: the tombstone disappears, and a later lookup finds the old value in a deeper level.

## Three situations from the tests

**Bottom level.** Keys `k01 … k15` and then `delete k01` make four flushes; the fourth table contains the tombstone. The merge writes L1, and nothing exists below L1, so the tombstone wins over `k01 = v01`, is dropped, and L1 has 14 entries:

```text
L1 000005.sst 14
end 1
not_found
```

**Data below.** First 32 keys build `L2 000011.sst 32`. Then `delete k01` plus 15 new keys are merged into L1. L2 exists below and holds `k01`, so the tombstone is kept: `L1 000016.sst 16`, `L2 000011.sst 32`, and `get k01` answers `not_found` because L1 is searched before L2.

**Reaching the bottom.** When later writes push that L1 table into L2, L2 is the deepest level: the tombstone and the old `k01` disappear together, and L2 ends with 62 entries (32 + 15 + 16 − 1).

```mermaid
---
title: Drop or keep a winning tombstone
---
flowchart LR
  win[merge picks a tombstone for key x] --> below{any table deeper than the output level?}
  below -- yes --> keep[write the tombstone]
  below -- no --> drop[drop it: nothing older remains]
```

Deleting every key and compacting leaves no table at all: `tables` prints `end 0` and the directory holds only `wal.log`. Tombstones for keys that never existed are purged the same way.

## Implementation direction

- Decide "is this output the bottom?" once per merge, before writing the output, by looking at the levels of the tables that are not inputs.
- Apply the drop after choosing the newest version, never before: a put newer than a tombstone must survive the merge as a value.
- Handle the empty output explicitly: delete the inputs, write nothing, and leave the level empty.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 8 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
i=1
while [ $i -le 8 ]; do printf 'delete k%02d\n' $i; i=$((i+1)); done >> load
printf 'tables\nscan\n' >> load
kv data < load | grep -v '^ok$'
ls data
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- A deleted key comes back after a later compaction: you dropped a tombstone while a deeper level still existed.
- Entry counts are one too high at the bottom: the tombstone is dropped but the old value it hid was kept.
- An empty table file appears: an output with zero entries must not be written.
- A re-put key disappears: you dropped tombstones before choosing the newest version of the key.

## Acceptance criteria

- A tombstone merged into the deepest level is dropped with the value it hides.
- A tombstone is kept while an older level may still hold the key.
- The kept tombstone disappears once it is merged into the bottom level.
- Deleting every key and compacting leaves no table on disk.
- Tombstones for keys that never existed are purged at the bottom.
- A tombstone in L0 hides a value already compacted into L1.
- A key written again after its purge is readable.
- A put newer than a tombstone survives the merge.
