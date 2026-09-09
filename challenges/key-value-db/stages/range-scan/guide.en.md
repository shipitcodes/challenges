## Range Scans (K-Way Merge Iterator)

A range query `Scan(start, end)` yields sorted records across Memtable and SSTables via a multi-way merge iterator (min-heap).

### Mental Model: Multi-Way Merge

1. Instantiate cursor on Memtable and each relevant SSTable.
2. Advance min-heap by key order.
3. Deduplicate matching keys by favoring the newest source.
4. Suppress tombstones.

### Your Goal in this Stage

Implement multi-level range scanning for `op: "range-scan"`.

#### Input Format

```json
{
  "op": "range-scan",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "range-scan",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "range-scan"` and `fixture`.
2. **K-way merge**: Combine cursors in sorted order.
3. **Deduplicate**: Discard superseded older versions.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Yields sorted results in range.
- ✅ Deduplicates older versions accurately.
