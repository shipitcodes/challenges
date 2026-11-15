## How often it is right and how hard it works

Your engine now has both searches: the exact one, which is always right and computes one distance per vector, and the approximate one, which computes few and is sometimes wrong. The question every real system asks is **how often** it is wrong and **how much** it saves with given parameters. In this final stage you add `evaluate`, which runs a batch of queries through both paths and reports both quantities with exact integers.

### Recall

For one query, **recall@k** is the fraction of the k exact neighbours that the approximate search also returned:

$$
\text{recall@}k = \frac{\left|\,\text{approximate} \cap \text{exact}\,\right|}{\left|\,\text{exact}\,\right|}
$$

Over a batch, numerators and denominators are summed. The command prints both integers instead of a decimal fraction: `hits=382 total=400` is a recall of 0.955, with no rounding rules involved.

### The `evaluate` command

| Field (in order) | Value                                                                              |
| ---------------- | ---------------------------------------------------------------------------------- |
| `queries`        | an array of 1 to 1000 vectors; any invalid element answers `error invalid queries` |
| `k`              | integer from 1 to 10000                                                            |
| `metric`         | `"euclidean"` or `"cosine"`                                                        |
| `efSearch`       | integer from 1 to 10000, required                                                  |
| `filter`         | optional, as in `search`                                                           |

After the fields, the state: first each query in order (`error dimension mismatch: …`, `error zero vector`), then `error index not built` and `error metric mismatch: index uses <metric>`.

For each query:

1. **Exact**: the stage 4 best k with the filter (live vectors only).
2. **Approximate**: the stage 9 results with the same `k`, `efSearch`, and filter.
3. `hits` adds how many approximate ids are among the exact ones; `total` adds how many results the exact search has (k, or fewer when not enough are eligible); `visited` adds the approximate `visited`; `scanned` adds how many distances the exact search computed, that is, how many vectors were eligible.

Answer: `recall hits=<h> total=<t> visited=<v> scanned=<s>`.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[2,0]}
{"op":"upsert","id":"c","vector":[4,0]}
{"op":"upsert","id":"d","vector":[6,0]}
{"op":"upsert","id":"e","vector":[0,3]}
{"op":"upsert","id":"f","vector":[2,3]}
{"op":"upsert","id":"g","vector":[4,3]}
{"op":"upsert","id":"h","vector":[6,3]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":4,"seed":12}
{"op":"evaluate","queries":[[1,1],[5,2]],"k":3,"metric":"euclidean","efSearch":2}
{"op":"delete","id":"a"}
{"op":"delete","id":"f"}
{"op":"evaluate","queries":[[1,1],[5,2]],"k":3,"metric":"euclidean","efSearch":2}
{"op":"evaluate","queries":[[1,1]],"k":3,"metric":"cosine","efSearch":2}
```

```text
inserted a
inserted b
inserted c
inserted d
inserted e
inserted f
inserted g
inserted h
built nodes=8 layers=3 entry=f edges=31
recall hits=6 total=6 visited=20 scanned=16
deleted a
deleted f
recall hits=5 total=6 visited=20 scanned=12
error metric mismatch: index uses euclidean
```

After deleting `a` and `f`, exact search no longer sees them (`scanned` drops from 16 to 12) and the approximate search loses one neighbour: for the query `[1,1]` the `max(2, 3) = 3` beam ends with `a`, `b`, and `e`; the tombstone `a` takes one slot and `c` is left out.

### What the numbers show

In the test with 1500 vectors of 8 dimensions (`m = 8`, `efConstruction = 32`) and 40 queries with k = 10, each exact query computes 1500 distances (`scanned=60000`). As the beam widens, recall rises and so does the work:

```chart
type: line
title: Recall@10 by efSearch (40 queries, 1500 vectors)
unit: %
efSearch 10: 95.5
efSearch 20: 98.5
efSearch 40: 99.75
efSearch 100: 100
```

```chart
type: bar
title: Distances computed per query
unit: distances
exact: 1500
efSearch 10: 120.4
efSearch 20: 170.8
efSearch 40: 256.3
efSearch 100: 456.4
```

With a filter that keeps only 10% of the vectors, the picture changes: with `efSearch = 100` recall rises to 169 of 200, but the approximate search computes 8963 distances while the filtered exact search computes 3000. With very selective filters, scanning the eligible vectors can be cheaper than the graph; that is why real engines choose a strategy by selectivity.

### How to implement it

- `evaluate` needs no new algorithms: it reuses exact and approximate search. Make both return their counters (`scanned` and `visited`) along with the results.
- Validate **every** query before running any, so an error leaves no half-done results.
- Compare by id: an approximate result is a hit when its id is among the exact ones.

### Debugging

- `total` is larger than expected with a large k: add the actual number of exact results, not k.
- `scanned` does not drop after deleting or filtering: count only the eligible vectors exact search evaluated.
- `hits` counts tombstones: stage 9's approximate search already excludes them.
- You get `error index not built` where a dimension error was expected: validate the queries first, then the index.

### Acceptance criteria

- Reports hits, total, `visited`, and `scanned` on a small graph.
- A wider beam raises recall and work.
- The filter applies to both exact and approximate search.
- Deleted vectors leave both sides and reduce `scanned`.
- `total` counts at most the eligible vectors.
- `evaluate` requires a current index with the same metric.
- Validates `queries`, `k`, `metric`, `efSearch`, and `filter` before the index.
- Measures the recall of a cosine index.
