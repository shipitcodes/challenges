## Levelled Compaction

Compaction merges overlapping SSTables across levels, deduplicating superseded keys and reclaiming disk space while maintaining sorted order.

### Mental Model: Atomic Merge and File Manifest Update

1. Select overlapping tables between level $L$ and level $L+1$.
2. Merge sort records into new partitioned tables.
3. Atomically update file manifest and remove obsolete inputs.

### Your Goal in this Stage

Execute levelled table compaction for `op: "level-compaction"`.

#### Input Format

```json
{
  "op": "level-compaction",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "level-compaction",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "level-compaction"` and `fixture`.
2. **Merge sort**: Stream overlapping tables, drop shadowed versions.
3. **Atomic switch**: Update manifest and delete input files.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Merges overlapping SSTables.
- ✅ Reclaims space by discarding superseded data.
