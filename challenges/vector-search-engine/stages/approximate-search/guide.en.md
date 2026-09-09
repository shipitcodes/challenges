## Approximate Nearest Neighbor (ANN) Search and Recall Evaluation

Approximate search traverses the HNSW graph with a search beam (`efSearch`), yielding near-optimal neighbors at sub-linear latency.

### Mental Model: Graph Routing and Recall Verification

1. **ANN Search (`mode: "approximate"`)**:
   - Demands a built index. If unindexed, returns:
     `{"error": "build the index before approximate search"}`.
   - Traverses graph, recording inspected node count in `visited`.
2. **Quality Evaluation (`evaluate`)**:
   - Runs test `queries` through both exact and approximate routines.
   - Calculates **Recall**: ratio of exact top-$k$ matches retrieved by ANN.
   - Returns `{"recall": avgRecall, "queries": count}`.

### Your Goal in this Stage

Support approximate graph routing, precondition checks, and recall benchmarking.

#### Input Format

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"upsert","id":"c","vector":[2,0]}
{"op":"build","m":2,"seed":1}
{"op":"search","vector":[0.1,0],"k":2,"metric":"euclidean","mode":"approximate","efSearch":3}
```

#### Output Format

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"ok":true,"id":"c"}
{"built":true,"nodes":3,"m":2,"seed":1}
{"results":[{"id":"a","distance":0.1},{"id":"b","distance":0.9}],"visited":3}
```

### Step-by-Step Implementation Guide

1. **Precondition check**: Return error if approximate search called without built index.
2. **Greedy beam routing**: Traverse neighbors with capacity `efSearch`.
3. **Track visited**: Count unique nodes probed.
4. **Evaluate recall**: Measure intersection over exact ground truth.

### Acceptance Criteria

- ✅ Requires built index for approximate search.
- ✅ Emits `visited` probe metrics.
- ✅ Computes recall accuracy against exact ground truth.
