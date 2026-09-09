## Reads Across Storage Levels (Merged Reads)

Keys may reside across the active Memtable and various SSTables. Reads must inspect tiers in reverse-chronological order to return the newest version.

### Mental Model: Precedence Cascade

1. **Active Memtable**: Check first. If tombstone, key is deleted.
2. **Newest to oldest SSTables**: Inspect until key or tombstone found.
3. Return missing if absent across all tiers.

### Your Goal in this Stage

Resolve multi-level point reads for `op: "merged-reads"`.

#### Input Format

```json
{
  "op": "merged-reads",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "merged-reads",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "merged-reads"` and `fixture`.
2. **Cascade lookup**: Memtable $	o$ SSTables (newest first).
3. **Honor tombstones**: Halt and report missing upon encountering deletion marker.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves latest visible key version.
- ✅ Honors tombstones correctly.
