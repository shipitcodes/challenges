## Layers to get there fast

You already build a navigable layer with beam searches, links in both directions, and pruning. The weakness of a single layer is the starting point: every search begins at the same node and must cross the graph in short steps. HNSW adds increasingly sparse **upper layers**, like a highway network over local streets: the query starts at the top, where a few hops cover long distances, and goes down layer by layer to layer 0, which holds every node.

In this stage you turn levels on: a node of level `l` appears in layers `0` to `l` and has one neighbour list in each.

### Levels and the entry point

- The i-th node in id order receives `level(next(), m, maxLevel)` from the stage 5 generator, created fresh with the `build` seed. It is exactly the sequence `levels` prints for the same seed and `m`.
- The **entry point** is the node whose level is the index's top level. When a new node has a level **greater** than the current top, it becomes the entry. When it only equals it, the entry does not change: the first node to reach that level wins.

### Inserting a node of level l

```text
INSERT(q, l):
    if the index is empty:
        q has empty lists in layers 0..l; entry = q; top = l; stop
    ep = [entry]
    for layer from top down to l + 1:                  # layers above q
        ep = SEARCH-LAYER(q, ep, 1, layer)             # keep only the closest
    for layer from min(top, l) down to 0:
        best = SEARCH-LAYER(q, ep, efConstruction, layer)
        q's neighbours in layer = the first min(M, |best|) of best
        each neighbour e adds q to its list in that layer
            and, if the list exceeds its cap, keeps the ones closest to e
        ep = best                                      # the whole beam enters the next layer
    if l > top: entry = q; top = l
```

- A list's cap is **M** in layers 1 and above and **2M** in layer 0. A new node always chooses at most M neighbours per layer.
- `SEARCH-LAYER` is the one from stage 6. The descent uses `ef = 1`; connecting uses `efConstruction` and receives as entries **every** element of `best` from the layer above, not only the closest.
- Layers above q's level only help it find its way: q does not link in them.

```mermaid
---
title: An insertion's path through the layers
---
flowchart TD
  e[Entry at the top layer] --> d[Layers above l: SEARCH-LAYER with ef 1]
  d --> c[Layer min of top and l: SEARCH-LAYER with efConstruction]
  c --> k[Link M neighbours and prune to M in upper layers or 2M in layer 0]
  k --> n{Layers left below?}
  n -- yes --> c
  n -- no --> u[If l exceeds the top, q is the new entry]
```

### A complete example

Twelve points on an irregular grid, `m = 3`, `efConstruction = 6`, seed 2. The `levels` command shows the levels each node will receive in id order: `c` is the only level-2 node, which is why it is the entry; `d`, `f`, and `i` have level 1.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[3,1]}
{"op":"upsert","id":"c","vector":[6,0]}
{"op":"upsert","id":"d","vector":[9,1]}
{"op":"upsert","id":"e","vector":[1,4]}
{"op":"upsert","id":"f","vector":[4,5]}
{"op":"upsert","id":"g","vector":[7,4]}
{"op":"upsert","id":"h","vector":[10,5]}
{"op":"upsert","id":"i","vector":[0,8]}
{"op":"upsert","id":"j","vector":[3,9]}
{"op":"upsert","id":"k","vector":[6,8]}
{"op":"upsert","id":"l","vector":[9,9]}
{"op":"levels","seed":2,"m":3,"count":12}
{"op":"build","metric":"euclidean","m":3,"efConstruction":6,"seed":2}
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
inserted h
inserted i
inserted j
inserted k
inserted l
levels 0 0 2 1 0 1 0 0 1 0 0 0
built nodes=12 layers=3 entry=c edges=70
graph nodes=12 layers=3 entry=c edges=70
node a level=0 L0=b,e,c,d
node b level=0 L0=a,c,e,f,d,i
node c level=2 L2=- L1=d,f,i L0=b,d,g,f,a,e
node d level=1 L1=c,f,i L0=c,g,h,b,a
node e level=0 L0=f,b,a,i,j,c
node f level=1 L1=i,c,d L0=e,g,k,b,j,i
node g level=0 L0=f,h,d,c,k,l
node h level=0 L0=g,d,l,f
node i level=1 L1=f,c,d L0=j,e,f,b
node j level=0 L0=i,k,f,e
node k level=0 L0=j,l,f,g
node l level=0 L0=k,h,g
```

Notice three details: layer 2 holds only `c`, so its list is `-`; in layer 1 no list exceeds 3 links; in layer 0 several reach 6 (2M).

With `maxLevel: 1` the same set ends up with two layers: `c` drops to level 1 and the graph changes. With another seed, the levels, the entry, and the links change.

### How to implement it

- Reuse stage 6's `SEARCH-LAYER` and pruning; what is new are the per-layer loops and the entry update.
- Keep an array of lists per node, indexed by layer (`l + 1` lists for a node of level `l`).
- The largest test indexes 1500 vectors of 8 dimensions with `m = 8` and `efConstruction = 32`. Avoid operations that walk the whole index inside an insertion (searching lists with a linear scan of the store, sorting every node…). A straightforward Python implementation takes a few seconds.

### Debugging

- `entry` does not match: a node that **equals** the top level does not replace the entry.
- Upper-layer lists have more than M links: the layer 0 cap (2M) applies only to layer 0.
- Upper layers match but layer 0 does not: when moving down a layer, pass all of `best` as entries, not only the first.
- Levels do not match `levels`: insert in id order and draw one generator value per node, including the first.
- Compare your output with `graph` on the twelve-node example before moving to generated data: small differences are easier to debug there.

### Acceptance criteria

- Node levels follow the seed's level sequence.
- A tie on the top level keeps the first entry point.
- A node above the top level becomes the entry.
- `maxLevel` limits the number of layers.
- Upper layers with M links and layer 0 with 2M.
- Another seed produces another graph.
- Builds a layered graph of 300 vectors.
- Builds a layered graph of 1500 vectors.
- Builds a layered graph with cosine.
- Rebuilding with the same parameters reproduces the graph.
