## HNSW Graph Index Construction

At scale, linear search is computationally intractable. HNSW indexes vectors into multi-layer navigable small world graphs.

### Mental Model: Index State and Mutation Invalidation

- **`build`**: Takes `m` (connectivity degree) and `seed`. Sets `indexed = true` and returns build metadata.
- **`stats`**: Exposes graph statistics (`nodes`, `dimension`, `indexed`, `m`).
- **Mutation Invalidation**: Any subsequent `upsert` invalidates index synchronization (`indexed` becomes `false`, `m` becomes `null`).

### Your Goal in this Stage

Implement `op: "build"` and `op: "stats"` tracking index state.

#### Input Format

```json
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[1,0]}
{"op":"build","m":2,"seed":7}
```

#### Output Format

```json
{"ok":true,"id":"a"}
{"ok":true,"id":"b"}
{"built":true,"nodes":2,"m":2,"seed":7}
```

### Step-by-Step Implementation Guide

1. **Handle `build`**: Store `m`, set `indexed: true`.
2. **Handle `stats`**: Output node count, dimension, and index status.
3. **Invalidate on upsert**: Reset `indexed: false` if mutated.
4. **Emit output**: Print JSON objects.

### Acceptance Criteria

- ✅ Builds graph index with reproducible seeds.
- ✅ Accurately reflects index status in `stats`.
- ✅ Invalidates index on vector mutations.
