## Exact K-NN Search with Metadata Filtering

Exact K-Nearest Neighbors performs an exhaustive linear scan computing distances against all stored embeddings, returning the top-$k$ closest matches, with optional metadata filtering.

### Mental Model: Linear Scan, Ranking, and Tie-breaking

1. **Metadata Filtering**: If `filter` is present, discard records missing matching key-value pairs.
2. **Distance Ranking**: Sort candidates primarily by distance ascending.
3. **Tie-breaking**: Sort secondary ties lexicographically by `id` ascending.
4. **Top-K**: Slice first $k$ items.

### Your Goal in this Stage

Implement `op: "search"` exhaustive ranking.

#### Input Format

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[3,4]}
{"op":"upsert","id":"c","vector":[1,1]}
{"op":"search","vector":[0,1],"k":2,"metric":"euclidean"}
```

#### Output Format

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"ok":true,"id":"c"}
{"results":[{"id":"a","distance":1},{"id":"c","distance":1}]}
```

### Step-by-Step Implementation Guide

1. **Filter candidates**: Apply metadata filters.
2. **Compute distances**: Measure distance to query vector.
3. **Sort with tie-breaker**: Order by `distance` then `id`.
4. **Slice top-k**: Emit `{"results": results}`.

### Acceptance Criteria

- ✅ Returns top-$k$ nearest neighbors.
- ✅ Resolves equal-distance ties alphabetically.
- ✅ Honors metadata filters.
