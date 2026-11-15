## How much did that write really cost?

Your engine is complete: a durable WAL, flushes to verified SSTables with a sparse index and a Bloom filter, merged reads and scans, and levelled compaction that purges tombstones. The last question is the one that decides disk budgets in production: **for each byte the user writes, how many bytes does the engine write?** That ratio is the **write amplification**. In this stage you count every byte your engine writes and report it.

## The counters

Five new names for `stat`, all per session (they start at 0 in every new process):

- `user_bytes`: for each successful `put`, key length + value length; for each successful `delete`, key length.
- `wal_bytes`: the size of every record appended to `wal.log` (`13 + K + V`).
- `flush_bytes`: the size of every table file written by a flush.
- `compaction_bytes`: the size of every table file written by a compaction, intermediate cascade outputs included.
- `write_amplification`: the ratio below.

$$
\text{WA} = \frac{\text{wal\_bytes} + \text{flush\_bytes} + \text{compaction\_bytes}}{\text{user\_bytes}}
$$

Print it with exactly two decimals, **truncated** (not rounded), using integer arithmetic so every language agrees: compute `q = (wal_bytes + flush_bytes + compaction_bytes) × 100 / user_bytes` with integer division, then print `q / 100`, a dot, and `q mod 100` with two digits. If `user_bytes` is 0, print `0.00`. Reads, rejected commands and the WAL truncation done by recovery count nothing.

## An example

```sh
kv data <<'EOF'
put a 1
put b 22
put c 333
put d 4444
stat user_bytes
stat wal_bytes
stat flush_bytes
stat compaction_bytes
stat write_amplification
EOF
echo "000001.sst=$(( $(wc -c < data/000001.sst) ))"
```

The four puts carry 14 user bytes and append `15 + 16 + 17 + 18 = 66` WAL bytes; the fourth one flushes a 104-byte table. So `q = (66 + 104 + 0) × 100 / 14 = 1214`:

```text
ok
ok
ok
ok
user_bytes 14
wal_bytes 66
flush_bytes 104
compaction_bytes 0
write_amplification 12.14
000001.sst=104
```

Small values make the ratio look terrible: each 2-byte write pays 13 bytes of WAL header plus its share of block, index, filter and footer overhead. Real engines use kilobyte values and megabyte memtables, but the shape of the cost is the same.

## Where the bytes go

For 96 distinct keys `k01 … k96` with 3-byte values, the session writes:

```chart
type: bar
title: Bytes written by 96 puts
unit: bytes
user data: 576
WAL: 1824
flushes: 2784
compaction: 9439
```

Compaction dominates: every entry is rewritten when L0 merges into L1, again when L1 cascades into L2, and again into L3. With leveling, each level an entry crosses costs roughly one more rewrite of it, which is why write amplification grows with the number of levels. Overwrite-heavy workloads behave differently: if the same 4 keys are written 64 times, compaction keeps only 4 entries and writes very little.

This is the classic LSM trade-off. Leveling (one run per level, as here) keeps reads cheap and amplifies writes; _tiering_ (several runs per level, like Cassandra's size-tiered compaction) writes less and reads more. RocksDB exposes these counters for the same reason you just did: to tune the memtable size, level ratio and compaction style against real workloads.

## Implementation direction

- Increment the counters at the single place where each kind of byte is written: the WAL append, the flush and the compaction output.
- Count file sizes from the bytes you actually wrote, not from an estimate.
- Use 64-bit integers; multiply before dividing.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 64 ]; do printf 'put k%d v%02d\n' $(( i % 4 )) $i; i=$((i+1)); done > load
printf 'stat compaction_bytes\nstat write_amplification\ntables\n' >> load
kv data < load | grep -v '^ok$'
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `flush_bytes` differs from `wc -c` of the table: you counted entries or the data blocks only.
- `compaction_bytes` too small after a cascade: count every compaction output, including the L1 table that is immediately merged into L2.
- `12.15` instead of `12.14`: you rounded; the ratio is truncated with integer arithmetic.
- Counters are not zero in a new session: they are per process and must not be persisted.

## Acceptance criteria

- `user_bytes` counts key and value bytes; `wal_bytes` counts whole records.
- `flush_bytes` equals the size of the flushed table.
- `compaction_bytes` equals the size of the compaction output.
- A session without writes reports zero and `0.00`.
- Byte counters start at zero in every session.
- Rejected commands and reads write and count nothing.
- Cascading through levels rewrites data and raises the amplification.
- Overwriting the same keys keeps the compaction output small.
- A mixed workload survives a torn WAL tail and reports a consistent state.
