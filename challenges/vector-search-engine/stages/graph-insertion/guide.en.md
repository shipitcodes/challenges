## A graph built by searching

Exact search computes one distance per stored vector. A graph index avoids that scan: every vector is a **node** with a short list of nearby **neighbours**, and a query walks from neighbour to neighbour toward the query's region. That structure is called a navigable small world graph (NSW) and it is the base layer of [HNSW](https://arxiv.org/abs/1603.09320 "Malkov and Yashunin, 2016: the paper that defines Hierarchical Navigable Small World").

You already have the seeded generator. In this stage you build a **single-layer** graph: every test uses `maxLevel: 0`, so every node has level 0. In stage 7 you will add the upper layers on top of exactly these pieces.

### The total "closer" order

Throughout the index, "closer to q" means a smaller **(distance to q, id)**: first the stage 2 distance; on a tie, the byte-wise smaller id. With this order there are no ties, which is why the resulting graph is unique.

### Searching one layer

Inserting a node requires finding its neighbours in the graph that already exists, and that is done with a beam search. This definition is part of the contract: you will use it to build and, in stage 8, to query.

```text
SEARCH-LAYER(q, entries, ef, layer):
    visited    = ids of entries
    candidates = entries              # waiting to be expanded
    best       = the ef closest of entries
    while candidates is not empty:
        c = remove the closest from candidates
        if c is farther than the farthest of best: stop
        for each neighbour e of c in that layer:
            if e is in visited: continue
            add e to visited
            if best has fewer than ef elements or e is closer than the farthest of best:
                add e to candidates and to best
                if best has more than ef elements: remove the farthest from best
    return best (closest to farthest) and the size of visited
```

`candidates` is consumed from closest to farthest (a min-heap) and `best` keeps at most `ef` sorted elements. Compute each visited node's distance once per call. The result does not depend on the order in which you walk a neighbour list.

### Inserting a node (one layer)

Nodes are inserted **one by one in ascending id order**, whatever the order of the `upsert`s:

1. If the graph is empty, the node has no neighbours and becomes the **entry point**.
2. Otherwise, `best = SEARCH-LAYER(q, [entry], efConstruction, 0)`.
3. q's neighbours are the first `min(M, |best|)` of `best`.
4. Every neighbour e receives q in its list. If e's list exceeds **2M** links (the layer 0 cap), e keeps only the 2M closest **to e**, with the same total order. Pruning can leave one-way links: q points to e even when e no longer points to q.

```mermaid
---
title: Inserting a node into layer 0
---
flowchart LR
  q[New node q] --> s[SEARCH-LAYER from the entry with efConstruction]
  s --> m[Take the M closest]
  m --> l[Link q to them and them to q]
  l --> p{Does a neighbour exceed 2M?}
  p -- yes --> k[Keep its 2M closest]
  p -- no --> f[Done]
  k --> f
```

Note that the neighbours come from **the search**, not from all nodes. Choosing the M closest among all nodes would produce a different graph (and cost a full scan per insertion).

### Commands in this stage

| Command | Fields (in order)                                                                                                           | Answer                                                 |
| ------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `build` | `metric`, `m` (2 to 64), `efConstruction` (1 to 10000), `seed` (0 to 4294967295), optional `maxLevel` (0 to 16, default 16) | `built nodes=<n> layers=<layers> entry=<id> edges=<e>` |
| `graph` | —                                                                                                                           | a header and one line per node                         |
| `node`  | `id`                                                                                                                        | that node's line                                       |

- `build` indexes every live vector with the given metric and **replaces** any previous index. The i-th node (in id order) gets the level `level(next(), m, maxLevel)` from a fresh generator seeded with `seed`; with `maxLevel: 0` every level is 0, but it pays to draw one value per node already.
- `layers` is the top level plus one (0 for an empty index), `entry` is the entry point (`none` when empty), and `edges` is the sum of the lengths of all lists.
- With `metric: "cosine"`, if the store contains a zero vector, the answer is `error cannot index zero vector <id>` (the first by id) and the previous index is unchanged.
- `graph` prints `graph nodes=… layers=… entry=… edges=…` and then, in id order, `node <id> level=<l> L<l>=<list> … L0=<list>`. Each list is comma-separated and sorted by (distance to that node, id); an empty list is written `-`.
- `node` prints just that line. Errors in order: `error invalid id`, `error index not built`, `error not found <id>`.
- **Invalidation**: any accepted `upsert` (including `generate`) discards the index. From then on, `graph` and `node` answer `error index not built` until the next `build`. A rejected command discards nothing.

```jsonl
{"op":"upsert","id":"a","vector":[0]}
{"op":"upsert","id":"b","vector":[1]}
{"op":"upsert","id":"c","vector":[3]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"graph"}
```

```text
inserted a
inserted b
inserted c
built nodes=3 layers=1 entry=a edges=6
graph nodes=3 layers=1 entry=a edges=6
node a level=0 L0=b,c
node b level=0 L0=a,c
node c level=0 L0=b,a
```

Step by step: `a` enters the empty graph and is the entry. `b` searches from `a`, finds it, and they link. `c` searches from `a` (distance 3), visits its neighbour `b` (distance 2), and keeps both; `a` and `b` add it to their lists.

Pruning shows up with a central node. Here `a` receives links from six nodes, but with M = 2 it keeps only 4; `f` and `g` still point to `a`:

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"upsert","id":"c","vector":[0,2]}
{"op":"upsert","id":"d","vector":[-3,0]}
{"op":"upsert","id":"e","vector":[0,-4]}
{"op":"upsert","id":"f","vector":[5,0]}
{"op":"upsert","id":"g","vector":[0,6]}
{"op":"build","metric":"euclidean","m":2,"efConstruction":2,"seed":1,"maxLevel":0}
{"op":"graph"}
```

```text
inserted a
inserted b
inserted c
inserted d
inserted e
inserted f
inserted g
built nodes=7 layers=1 entry=a edges=20
graph nodes=7 layers=1 entry=a edges=20
node a level=0 L0=b,c,d,e
node b level=0 L0=a,c,f,e
node c level=0 L0=a,b,d,g
node d level=0 L0=a,c
node e level=0 L0=a,b
node f level=0 L0=b,a
node g level=0 L0=c,a
```

### How to implement it

- Keep the index apart from the store: a map from id to node (vector, level, and one neighbour list per layer), the entry point, the top level, the metric, and the parameters.
- For `candidates` use a [heap](ref:heap "Priority queue: always removes the smallest element") keyed by (distance, id). Python ships `heapq` and Go `container/heap`; TypeScript has no heap in its standard library, so write a binary one over an array (about thirty lines). For `best`, a sorted list of size `ef` is enough, or a second inverted heap.
- Keep distances next to ids within one search so you do not recompute them.
- Sort lists when printing; then you do not depend on internal order.

### Debugging

- `edges` is larger than expected: pruning is missing, or the cap is not 2M.
- Lists match as sets but not in order: sort them by distance to the list's **owner**, then by id.
- The graph changes when you reverse the `upsert` order: insert by id.
- You see neighbours the search would never visit: you are choosing among all nodes instead of among `best`.
- With `efConstruction: 1` each new node gets a single neighbour: that is correct, `best` holds only one element.

### Acceptance criteria

- Builds an empty index.
- The first node becomes the entry point.
- Links three points in both directions.
- Builds the graph of a grid with M=2.
- Inserts in id order even when upserts arrive reversed.
- Pruning keeps the 2M closest links.
- Pruning breaks ties by id.
- `efConstruction` bounds candidates and links.
- Inspects nodes of a 200-vector graph.
- Orders links by cosine distance.
- A later upsert discards the index.
- `graph` and `node` require an index and an existing id.
- Validates `build` fields and rejects zero vectors under cosine.
- A second build replaces the first.
