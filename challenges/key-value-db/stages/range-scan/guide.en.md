## Reading many keys at once

You already answer point lookups in at most one block per table, skipping tables with a Bloom filter. Sorted storage has another big advantage over a hash table: **range queries**. `scan` lists the live keys of a range in key order. Because the versions of the keys in a range are spread over the memtable and several tables, a scan is a **merge**: of each key it shows only the newest version, and it hides keys whose newest version is a tombstone.

## The `scan` command

```text
scan                  every live key
scan <start>          live keys ≥ start
scan <start> <end>    live keys ≥ start and < end
```

The range is **half-open**: it includes `start` and excludes `end`. Neither bound has to exist as a key. The response is one line per live key in byte order, `<key> <value>`, followed by `end <count>`:

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
kv data <<'EOF'
put d 4
put e 5
scan b d
scan aa c
EOF
```

The first session flushes nothing (three keys), the second flushes `a … d` into a table and keeps `e` in the memtable, and both scans merge them:

```text
ok
ok
ok
ok
ok
b 2
c 3
end 2
b 2
end 1
```

Rules:

- If `start ≥ end`, or nothing falls in the range, the response is just `end 0`.
- Arguments follow the usual grammar: more than two keys, or an empty key (`scan a␠`), answer `error bad arguments`.
- Scans do **not** change `blocks_read` or `bloom_negatives`: those counters measure point lookups.
- If a block a scan needs fails verification, the whole response is `error corruption`, with no partial lines.

## The merge

Picture one sorted stream per source (the memtable and each table, in search order). Repeatedly take the smallest key among the stream heads; when several streams hold the same key, the one from the newest source wins and the others are discarded. Then emit the winner if it is a value and inside the range.

```mermaid
---
title: Merging three sources
---
flowchart LR
  m["memtable: c=new"] --> merge[take smallest key, newest source wins]
  t2["000002: b=mid c=mid e=mid f=mid"] --> merge
  t1["000001: a=old b=old c=old d=old"] --> merge
  merge --> out["a=old b=mid c=new d=old e=mid f=mid"]
```

A [binary heap](ref:heap "Priority queue that returns the smallest element first") keyed by `(key, source rank)` gives an `O(N log S)` merge over `N` entries and `S` sources, and lets real engines stream results without loading everything. Collecting every source into one map and then sorting also meets the contract for the sizes in this project; if you do that, apply sources from oldest to newest so that newer versions overwrite older ones, and remember to drop tombstones only **after** merging.

## Implementation direction

- To read a table sequentially, walk its index: each entry gives a block to read and verify. Use the index to start at the first block that can contain `start` if you want to avoid reading earlier blocks.
- Compare bounds bytewise, like everything else.
- Build the whole response before writing it, so that a corruption error never leaves half a listing.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
put d 4
EOF
kv data <<'EOF'
delete b
put e 5
put c new
scan
scan b e
scan e b
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- A deleted key shows up: you filtered tombstones per source instead of after picking the newest version.
- An old value shows up: when keys tie, the older source wins in your merge.
- The `end` key is listed: the upper bound is exclusive.
- `Apple` after `apple`: comparisons must be bytewise, not case-insensitive.

## Acceptance criteria

- `scan` without arguments lists every live key in order.
- `scan start end` includes start and excludes end.
- `scan` with one key lists from that key to the end.
- `scan` merges the memtable and every table in key order.
- `scan` shows only the newest version of each key.
- Deleted keys are hidden whether the tombstone is in the memtable or a table.
- Empty databases, inverted and out-of-range scans print `end 0`.
- Scan order is unsigned byte order.
- `scan` accepts at most two non-empty keys.
- A new process scans the same live keys.
