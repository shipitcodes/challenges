## Index B-Tree Probing

Secondary indices store indexed keys paired with corresponding table `rowid` pointers.

### Mental Model: Index Binary Search

Probe index pages (`0x02` interior, `0x0a` leaf) via binary search to resolve matching `rowid` values.

### Your Goal in this Stage

Probe secondary index B-trees for `op: "index-btree"`.

#### Input Format

```json
{
  "op": "index-btree",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "index-btree",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "index-btree"` and `fixture`.
2. **Traverse index**: Binary search index pages to extract matching rowids.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves keys in index B-trees.
- ✅ Extracts candidate rowid values.
