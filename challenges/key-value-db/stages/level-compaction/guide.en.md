## The price of fast writes

You already have a complete read path: memtable, tables in search order, Bloom filters, a sparse index and range scans. But every flush adds a table, and nothing ever removes one. Reads of missing keys get slower with every table, overwritten values keep occupying disk, and startup opens more and more files. **Compaction** pays the debt: it merges tables into fewer, larger ones, keeping only the newest version of each key. This stage implements a deterministic **levelled** compaction.

## Levels

- **L0** holds the tables produced by flushes. Their key ranges can overlap.
- Each deeper level **L1, L2, …** holds at most **one** table: one sorted run of keys. A lower level number is newer data.
- Capacity, counted in entries (tombstones included): L1 holds up to 16, and each level holds 4 times more than the previous one: 16, 64, 256…

## When compaction runs

Compaction is triggered only by a flush, inside the same command:

1. After a flush, if L0 has **4 tables**, merge all the L0 tables and the L1 table (if any) into one new **L1** table.
2. Then, starting with `n = 1`: while level `n` holds **more** than its capacity, merge the level `n` table and the level `n + 1` table (if any) into one new level `n + 1` table, and continue with `n + 1`.
3. Only then does the command answer `ok`.

Each output is written exactly like a flush (sorted blocks, index, filter, footer with its level; temporary file, sync, rename) and takes the next table id. After the output is in place, delete the input files. Writing first and deleting afterwards keeps the database readable if the process dies in between: the data then simply exists twice.

### The merge rule

For each key, keep **only the newest version** among the inputs: an L0 table with a higher id beats one with a lower id, any L0 table beats L1, and level `n` beats level `n + 1`. The output contains the winners in key order. In this stage, keep winning tombstones in the output; the next stage decides when they can go.

## A worked example

Sixteen distinct keys `k01 … k16` (four per flush) produce `000001.sst … 000004.sst`; the fourth flush triggers the merge into `000005.sst`:

```sh
i=1
while [ $i -le 16 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
printf 'tables\n' >> load
kv data < load | grep -v '^ok$'
ls data
```

```text
L1 000005.sst 16
end 1
000005.sst
wal.log
```

Sixteen more keys `k17 … k32` produce `000006 … 000009`. Their merge with L1 writes `000010.sst` at L1 with 32 entries, which exceeds 16, so L1 and the (empty) L2 are merged into `000011.sst` at L2. `tables` shows only `L2 000011.sst 32`. The next 16 keys fill L1 again; after 64 keys L2 holds 64 entries; the merge that would leave 96 entries in L2 pushes them to L3.

```mermaid
---
title: Compaction cascade
---
flowchart TD
  f[flush creates the 4th L0 table] --> m1[merge all L0 + L1 into a new L1 table]
  m1 --> c1{L1 above 16 entries?}
  c1 -- no --> done[answer ok]
  c1 -- yes --> m2[merge L1 + L2 into a new L2 table]
  m2 --> c2{L2 above 64 entries?}
  c2 -- no --> done
  c2 -- yes --> m3[merge L2 + L3 into a new L3 table]
```

Levels must survive restarts: they come from the footer of each table. The search order from the merged-reads stage (L0 newest first, then L1, L2…) already covers deeper levels.

## Why compaction is synchronous here

Production engines such as LevelDB and RocksDB run compaction on **background threads**, so that a write does not wait for megabytes of merging. That needs machinery this project does not test: a consistent snapshot of the table set for concurrent readers, reference counts so files are not deleted while being read, and write stalls when L0 grows faster than compaction drains it. Here compaction runs **inside the command that triggered it** and finishes before that command answers, which makes every `tables` listing and byte count deterministic. If you want to experiment with a background thread, the observable behavior must stay the same: wait for the compaction to finish before the next mutation, before `tables`, `stat` and the end of the session.

## Implementation direction

- Reuse the table encoder from the flush: a compaction output is just a table built from merged entries.
- To read inputs, iterate every block of each table through the index (verify the blocks as usual).
- Merge inputs given in search order (newest first) and keep the first version of each key you meet; or apply them oldest first into an ordered map.
- Update the in-memory table list before deleting files, so that lookups never point at a deleted table.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 32 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
printf 'tables\nget k01\nget k32\n' >> load
kv data < load | grep -v '^ok$'
ls data
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- L1 ends up with fewer keys than expected: the L1 table was not included in the L0 merge.
- Old values come back after compaction: inputs were merged in the wrong recency order.
- Old files remain in `ls`: inputs were not deleted, or a temporary file was left behind.
- Unexpected ids: every output, including an intermediate L1 table that is immediately merged into L2, takes the next id.
- The cascade stops too early or too late: capacities are counted in entries and the condition is "more than", not "at least".

## Acceptance criteria

- The fourth L0 table triggers a merge into one L1 table and deletes the inputs.
- Three L0 tables do not trigger compaction.
- Duplicate keys keep only their newest version.
- Every key is still readable after compaction and a restart.
- A new L0 table wins over the compacted L1 table.
- An L1 table above 16 entries is merged into L2.
- After a cascade, the next compaction fills L1 again.
- L2 holds up to 64 entries before cascading to L3.
- Levels are read back from the table footers.
