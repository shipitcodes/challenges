## Sorted Memtable and Tombstones

LSM engines stage writes into a **sorted in-memory table (Memtable)** (SkipList or balanced BST), enabling efficient sequential flushes to disk.

### Mental Model: Lexicographical Ordering and Deletion Markers

- Keys sort by raw byte order.
- Deletions append a **tombstone** record shadowing older historical versions on disk.

### Your Goal in this Stage

Maintain a sorted memtable with tombstone tracking for `op: "memtable"`.

#### Input Format

```json
{
  "op": "memtable",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "memtable",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "memtable"` and `fixture`.
2. **Order keys**: Maintain sorted tree/skiplist.
3. **Record tombstones**: Flag deleted keys with deletion sentinel.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Keeps keys sorted.
- ✅ Uses tombstones for deletions.
