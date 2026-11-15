## Delete without breaking the graph

Your index already answers approximate queries. But a real store changes: documents get deleted and subsets are searched with filters. Truly removing a node from the graph is expensive, because other nodes rely on it to reach distant regions. That is why real engines such as [hnswlib](https://github.com/nmslib/hnswlib "Reference C++ HNSW implementation; its markDelete leaves the node in the graph") use **tombstones**: the deleted node stays in the graph as a route, but never appears in a result again.

In this stage you define what `delete` and `filter` do on the index.

### Tombstones

- An accepted `delete` with a current index removes the vector from the store (as in stage 1) and **marks** its node in the index. The index stays current.
- The marked node keeps its level and lists, and other nodes still link to it. `SEARCH-LAYER` walks through it and counts it in `visited` like any other. If it was the entry point, it still is.
- `graph` and `node` show it with the word `deleted` after the level: `node f level=1 deleted L1=… L0=…`. `nodes` and `edges` do not change.
- `get` answers `error not found` and exact search no longer considers it, because the vector left the store.
- A rejected `delete` (`error not found`) does not touch the index.
- An `upsert` still discards the index. The next `build` indexes only live vectors: the tombstones disappear.

### Filters after the beam

In approximate mode, `filter` applies **after** the layer 0 search:

1. `K-NN-SEARCH` runs exactly as in stage 8, with a `max(efSearch, k)` beam in layer 0. Neither filters nor tombstones change the walk.
2. Tombstones and nodes that fail the filter are removed from the final beam.
3. The results are the first k that remain, **even if fewer than k**.

This post-filter is the simplest strategy and it has a visible cost: with a selective filter, the beam fills up with candidates that are discarded afterwards. Exact search filters **before** ranking and always finds k when they exist.

```jsonl
{"op":"upsert","id":"a","vector":[0,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"b","vector":[2,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"c","vector":[4,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"d","vector":[6,0],"metadata":{"row":"bottom"}}
{"op":"upsert","id":"e","vector":[0,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"f","vector":[2,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"g","vector":[4,3],"metadata":{"row":"top"}}
{"op":"upsert","id":"h","vector":[6,3],"metadata":{"row":"top"}}
{"op":"build","metric":"euclidean","m":2,"efConstruction":4,"seed":12}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","mode":"approximate","efSearch":3,"filter":{"row":"top"}}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","mode":"approximate","efSearch":8,"filter":{"row":"top"}}
{"op":"search","vector":[3,0],"k":3,"metric":"euclidean","filter":{"row":"top"}}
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
results 0 visited=11
results 3 f:3.162278 g:3.162278 e:4.242641 visited=12
results 3 f:3.162278 g:3.162278 e:4.242641
```

With `efSearch = 3` the three best layer 0 nodes are in the bottom row and the filter discards all of them. With `efSearch = 8` the beam reaches the top row.

A tombstone still works as a bridge. In the stage 8 single-layer graph, `b` is the step that leads toward `d`; after deleting it, the search still goes through it:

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
{"op":"delete","id":"b"}
{"op":"search","vector":[6,0],"k":1,"metric":"euclidean","mode":"approximate","efSearch":3}
{"op":"node","id":"b"}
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
deleted b
results 1 d:3.605551 visited=8
node b level=0 deleted L0=g,e,d,f
```

If your implementation skipped tombstones while walking, this search would not reach `d`.

### How to implement it

- Keep a set of deleted ids in the index. `delete` updates it only when an index exists.
- Do not change `SEARCH-LAYER`. Filtering happens at the end of the approximate query, with the same stage 4 "is it eligible?" function plus the tombstone check.
- Cut to k **after** filtering.

### Debugging

- A deleted id appears in the results: filter the final beam by tombstones.
- The search stops finding neighbours after a deletion, or `visited` drops: you are skipping tombstones during the walk; they must keep routing.
- You always get k results under a selective filter: you are filtering during the walk or widening the beam; the contract filters afterwards.
- `graph` still shows `deleted` after a new `build`: rebuild from live vectors only and start with an empty deleted set.

### Acceptance criteria

- A deleted node stays in the graph marked `deleted`.
- Searches never return deleted ids.
- The search still traverses a deleted node.
- A deleted entry point still starts the search.
- The filter applies after the beam and may leave fewer than k.
- Combines tombstones and filters.
- With every node deleted it returns nothing but still visits.
- Rebuilding removes the tombstones.
- A failed delete leaves the index unchanged.
- A selective filter on 1500 vectors needs a wider beam.
