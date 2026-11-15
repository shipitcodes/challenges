## Query the graph instead of scanning

You already build the complete HNSW graph and can inspect it with `graph`. Now you use it for what it is for: answering queries while computing **far fewer distances** than exact search. In exchange, the answer is **approximate**: with a narrow beam the walk can stop in a local minimum and miss the true neighbour.

### The approximate query

```text
K-NN-SEARCH(q, k, efSearch):
    if the index is empty: empty results, visited = 0
    ep = [entry]; visited = 0
    for layer from top down to 1:
        ep, v = SEARCH-LAYER(q, ep, 1, layer);   visited = visited + v
    best, v = SEARCH-LAYER(q, ep, max(efSearch, k), 0);   visited = visited + v
    results = the first k of best
```

- Upper layers are crossed with a beam of 1: they only get you close.
- In layer 0 the beam is `max(efSearch, k)`: never smaller than the requested results.
- **`visited`** is the sum, over every `SEARCH-LAYER` call of the query, of the size of its visited set (entries count). It equals the number of distances the query computes when each call computes each distance once. A node that appears in two layers counts in both.

Compare: exact search computes one distance per vector. In the test with 1500 vectors of 8 dimensions, a query with `efSearch = 16` computes 148.

```chart
type: bar
title: Distances computed by one query over 1500 vectors
unit: distances
exact search: 1500
HNSW with efSearch 16: 148
```

### Contract

`search` with `"mode":"approximate"` uses the index. Fields are validated in this order: `vector`, `k`, `metric`, `mode`, `efSearch` (required in this mode, integer from 1 to 10000), `filter`. In exact mode `efSearch` is ignored. After the fields, the state:

1. `error dimension mismatch: expected <d>, got <n>`.
2. `error zero vector` with cosine and a zero query.
3. `error index not built` when there is no index (never built, or an `upsert` discarded it).
4. `error metric mismatch: index uses <metric>` when `metric` is not the index's. Exact search stays available with any metric.

Answer: the same `results` line as exact search followed by ` visited=<v>`. An empty index answers `results 0 visited=0`. Filters on the index arrive in stage 9; until then the tests do not combine `filter` with approximate mode.

### A local minimum

![Eight-point graph: from entry a, a beam of 1 stops at f; a beam of 3 goes through b and reaches d, the nearest neighbour of q](assets/local-minimum.svg "Local minimum: the beam of 1 stays at f; the beam of 3 reaches d")

```jsonl
{"op":"upsert","id":"a","vector":[0,1]}
{"op":"upsert","id":"b","vector":[4,5]}
{"op":"upsert","id":"c","vector":[9,9]}
{"op":"upsert","id":"d","vector":[8,3]}
{"op":"upsert","id":"e","vector":[7,8]}
{"op":"upsert","id":"f","vector":[1,1]}
{"op":"upsert","id":"g","vector":[3,5]}
{"op":"upsert","id":"h","vector":[8,6]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":1}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":3}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean"}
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
built nodes=8 layers=1 entry=a edges=24
results 1 f:5.099020 visited=5
results 1 d:3.605551 visited=8
results 1 d:3.605551
```

With `efSearch = 1`: the search starts at `a` (distance 6.08) and visits its neighbours `f` (5.10), `b` (5.39), and `c` (9.49); `f` replaces `a` as the best. Expanding `f` only finds `g` (5.83), which does not improve; the rest were already visited. It ends at `f` after visiting `a`, `f`, `b`, `c`, and `g`: `visited=5`. With `efSearch = 3`, `b` fits in the beam, gets expanded, and discovers `d`, the true neighbour.

### How to implement it

- The query reuses `SEARCH-LAYER` unchanged: what is new is the descent, the `max(efSearch, k)` width, and the `visited` sum.
- Make `SEARCH-LAYER` return the size of its visited set along with the beam.
- The index remembers the metric it was built with; compare it with the query's before searching.

### Debugging

- `visited` is lower than expected: also add the upper-layer calls and count each call's entries.
- `visited` is slightly higher: you are counting repeated nodes within one call; use the visited set.
- With `k` larger than `efSearch` you get fewer than k results: the layer 0 beam is `max(efSearch, k)`.
- Your approximate result always matches the exact one and `visited` equals the node count: you are scanning the whole index instead of walking the graph.
- `error index not built` after a `generate`: that is correct, `generate` also discards the index.

### Acceptance criteria

- With a wide beam it matches exact search.
- A beam of 1 stops at a local minimum.
- `visited` adds the visited nodes of every layer.
- Layer 0 uses `max(efSearch, k)`.
- With k above the index size it returns every reachable node.
- An empty index answers `results 0 visited=0`.
- On 1500 vectors it computes far fewer distances than a full scan.
- With `efSearch` equal to k some true neighbours are missed.
- Requires a current index.
- The query metric must match the index metric.
- `efSearch` is required in approximate mode and ignored in exact mode.
- Searches approximately in a cosine index.
